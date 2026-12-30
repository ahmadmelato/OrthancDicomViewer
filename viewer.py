from urllib.error import HTTPError
import io
from ipaddress import IPv4Address
import json
import re
import threading
import ssl
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.request import Request, urlopen

import numpy as np
from PIL import Image
from pydicom import dcmread
from pydicom.pixels import pixel_array

root = Path(__file__).resolve().parent
config_path = Path('/etc/orthanc/dicomView.json')
if not config_path.exists():
    config_path = root / 'dicomView.json'
config = json.loads(config_path.read_text(encoding='utf-8'))
ip = IPv4Address(config.get('orthanc_ip', config.get('ip')))
port = config.get('orthanc_port', config.get('port'))
viewer_ip = IPv4Address(config.get('viewer_ip', '127.0.0.1'))
viewer_port = config.get('viewer_port', config.get('viewerPort', 8090))
viewer_https = config.get("viewer_https", not viewer_ip.is_loopback)
if type(viewer_https) is not bool:
    raise ValueError("viewer_https must be true or false")
for key, value in [('orthanc_port', port), ('viewer_port', viewer_port)]:
    if type(value) is not int or not 1 <= value <= 65535:
        raise ValueError(f'{config_path} {key} must be an integer between 1 and 65535')
orthanc_url = f'http://{ip}:{port}'
slots = threading.Semaphore(4)
uid = r'[a-f0-9]{8}(?:-[a-f0-9]{8}){4}'


def fetch(path, auth):
    request = Request(orthanc_url + path, headers={'Authorization': auth} if auth else {})
    with urlopen(request, timeout=20) as response:
        return response.read()


def first(value):
    return float(str(value).strip('[]').split(',')[0])


def render(instance, frame, mode, auth):
    data = dcmread(io.BytesIO(fetch('/instances/' + instance + '/file', auth)))
    pixels = pixel_array(data, index=int(frame))
    if pixels.ndim == 2:
        values = pixels.astype('float32') * float(data.get('RescaleSlope', 1)) + float(data.get('RescaleIntercept', 0))
        presets = {'lung': (-600, 1500), 'bone': (500, 2000), 'brain': (40, 80), 'soft': (50, 400)}
        if mode in presets:
            center, width = presets[mode]
        elif 'WindowCenter' in data and 'WindowWidth' in data:
            center, width = first(data.WindowCenter), first(data.WindowWidth)
        else:
            low, high = values.min(), values.max()
            center, width = (low + high) / 2, high - low
        pixels = np.clip(((values - center + .5) / max(width - 1, 1) + .5) * 255, 0, 255).astype('uint8')
        if data.PhotometricInterpretation == 'MONOCHROME1':
            pixels = 255 - pixels
    image = Image.fromarray(pixels)
    if mode == 'thumb':
        image.thumbnail((160, 120))
    buffer = io.BytesIO()
    image.save(buffer, 'PNG', compress_level=1)
    return buffer.getvalue()


def api(path, auth):
    if path == '/api/studies':
        rows = json.loads(fetch('/studies?expand', auth))
        result = []
        for row in rows:
            tags = row['MainDicomTags']
            name = (row.get('PatientMainDicomTags') or {}).get('PatientName') or ''
            name = next((part for part in name.split('=') if part.strip(' ^')), '')
            result.append(dict(studyUID=tags.get('StudyInstanceUID', ''),
                               patientKey=row.get('ParentPatient', ''),
                               receivedAt=row.get('LastUpdate') or '',
                               patientName=' '.join(name.replace('^', ' ').split()),
                               id=row['ID'], date=tags.get('StudyDate', ''),
                               title=tags.get('StudyDescription') or 'Untitled study',
                               count=len(row['Series'])))
        return sorted(result, key=lambda r: (r['receivedAt'], r['id']), reverse=True)
    if re.fullmatch('/api/studies/' + uid + '/series', path):
        result = []
        for row in json.loads(fetch(path[4:], auth)):
            tags = row['MainDicomTags']
            modality = tags.get('Modality', '')
            if modality in ('PR', 'SR', 'KO') or not row['Instances']:
                continue
            result.append(dict(id=row['ID'], modality=modality, title=tags.get('SeriesDescription') or modality,
                               number=tags.get('SeriesNumber', '0'), count=len(row['Instances']),
                               sample=row['Instances'][len(row['Instances']) // 2]))
        return result
    if re.fullmatch('/api/series/' + uid + '/ordered-slices', path):
        return json.loads(fetch(path[4:], auth))['Slices']
    return None


def valid_host(host, local_address):
    address = IPv4Address(local_address) if viewer_ip.is_unspecified else viewer_ip
    names = {str(address)}
    if address.is_loopback:
        names.add('localhost')
    if viewer_port == (443 if viewer_https else 80) and host in names:
        return True
    return host in {f'{name}:{viewer_port}' for name in names}


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args):
        super().__init__(*args, directory=str(root / 'dist'))

    def log_message(self, *args):
        pass

    def do_GET(self):
        if not valid_host(self.headers.get('Host'), self.connection.getsockname()[0]):
            return self.send_error(403)
        if re.fullmatch(r'/dicom(?:/viewer(?:/[a-zA-Z0-9-]+)?)?/?', self.path.partition('?')[0]):
            self.path = '/index.html'
        if not self.path.startswith('/api/'):
            return super().do_GET()
        auth = self.headers.get('Authorization', '')
        if not auth.lower().startswith('basic '):
            auth = ''
        match = re.fullmatch('/api/instances/(' + uid + ')/frames/([0-9]+)/(auto|thumb|lung|bone|soft|brain)', self.path)
        try:
            with slots:
                if match:
                    payload = render(*match.groups(), auth)
                else:
                    rows = api(self.path, auth)
                    if rows is None:
                        return self.send_error(404)
                    payload = json.dumps(rows).encode()
        except HTTPError as error:
            if error.code == 401:
                self.send_response(401)
                self.send_header('WWW-Authenticate', 'Basic realm="Orthanc", charset="UTF-8"')
                self.send_header('Cache-Control', 'no-store')
                self.send_header('Content-Length', '0')
                self.end_headers()
                return
            return self.send_error(403 if error.code == 403 else 502)
        except Exception as error:
            print(type(error).__name__, flush=True)
            return self.send_error(502)
        self.send_response(200)
        self.send_header('Content-Type', 'image/png' if match else 'application/json')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        try:
            self.wfile.write(payload)
        except ConnectionError:
            pass


def create_server():
    context = None
    if viewer_https:
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(config_path.with_suffix('.crt'), config_path.with_suffix('.key'))
    server = ThreadingHTTPServer((str(viewer_ip), viewer_port), Handler)
    if context:
        server.socket = context.wrap_socket(server.socket, server_side=True)
    return server


if __name__ == '__main__':
    with create_server() as server:
        server.serve_forever()
