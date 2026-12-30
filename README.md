# Orthanc DICOM Viewer

DicomView is a browser-based viewer for an existing Orthanc archive. Search studies by patient name, date or ID, open a series and scroll through its slices. The viewer supports touch zoom, panning, window presets, inversion and in-memory preloading.

The Vue frontend and Python server run separately from Orthanc. The server reads the Orthanc REST API, decodes DICOM images and returns PNG frames to the browser. No OHIF or DICOMweb plugin is required for viewing. The optional browser button below uses the existing OHIF button in classic Orthanc Explorer.

**For educational review only.** Use de-identified studies for testing. The viewer displays patient names and rendered images. Keep it off the public internet.

## 1. Download and install

These commands target Ubuntu with Git, Node.js 22.12+ and Python 3.12+ available. Run them as your regular user. If you already have a working Orthanc instance, leave it running.

```bash
sudo apt update
sudo apt install -y git python3 python3-venv curl
node --version
npm --version
python3 --version

git clone https://github.com/ahmadmelato/OrthancDicomViewer.git
cd OrthancDicomViewer
npm ci
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
```

## 2. Connect to Orthanc

The server reads `/etc/orthanc/dicomView.json` first. If absent, it reads [dicomView.json](dicomView.json) beside `viewer.py`. The two files are never merged. This is the viewer's own configuration. Keep the existing Orthanc configuration intact.

```json
{
  "orthanc_ip": "127.0.0.1",
  "orthanc_port": 8042,
  "viewer_ip": "127.0.0.1",
  "viewer_port": 8090,
  "viewer_https": false
}
```

| Field | Meaning |
| --- | --- |
| `orthanc_ip` | IPv4 address of Orthanc as seen from the Python server. Use loopback when both services share a host. |
| `orthanc_port` | Orthanc HTTP REST port, usually 8042. The DICOM transfer port is a separate setting. |
| `viewer_ip` | Local IPv4 address to listen on. Loopback limits access to the server itself. |
| `viewer_port` | Browser-facing port. Choose an unused port. |
| `viewer_https` | JSON boolean controlling TLS between the browser and viewer. |

Check connectivity from the viewer host. Adjust the address if Orthanc is remote.

```bash
curl -sS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8042/system
```

A 200 response means the endpoint answered. A 401 means Orthanc requires authentication. When prompted in the browser, enter an authorized Orthanc account. The viewer forwards HTTP Basic credentials to Orthanc. Keep passwords out of JSON and Git.

## 3. Build and start

```bash
npm start
```

Open [the study list](http://localhost:8090/dicom) on the same machine. Select a row to open its viewer. Use the browser Back button to return. Scroll or use the vertical slider to change slices. Pinch to zoom and drag to pan.

`npm start` builds the frontend and starts Python. The Vite development server alone does not serve the Orthanc API. Press Ctrl+C to stop the foreground process before installing the service.

## 4. Run automatically on Ubuntu with systemd

Run these commands from the cloned repository after building. The service uses a dedicated account and its own Python environment. On first installation, edit the new settings file before starting the service. Existing server settings are preserved.

```bash
npm run build
id dicomview >/dev/null 2>&1 || sudo useradd --system --user-group --no-create-home --shell /usr/sbin/nologin dicomview
sudo install -d /opt/DicomView /etc/orthanc
sudo cp -r dist viewer.py requirements.txt /opt/DicomView/
sudo python3 -m venv /opt/DicomView/.venv
sudo /opt/DicomView/.venv/bin/python -m pip install -r /opt/DicomView/requirements.txt
sudo test -e /etc/orthanc/dicomView.json || sudo install -m 644 dicomView.json /etc/orthanc/dicomView.json
sudo nano /etc/orthanc/dicomView.json
sudo -u dicomview test -r /etc/orthanc/dicomView.json && echo "Settings readable"
sudo install -m 644 deploy/dicomview.service /etc/systemd/system/dicomview.service
sudo systemctl daemon-reload
sudo systemctl enable --now dicomview
sudo systemctl status dicomview --no-pager
```

Check that the service account can read the viewer settings without granting access to Orthanc secrets. If Orthanc reads every JSON file in its configuration directory, keep viewer settings separate by using the fallback file in `/opt/DicomView/` and leaving `/etc/orthanc/dicomView.json` absent.

## 5. Open from another device

Set `viewer_ip` to the server's LAN address or `0.0.0.0` for all IPv4 interfaces. Restrict firewall access to authorized clients. Use the actual server IP in the browser. For example, if the server is `192.168.1.50`, open `https://192.168.1.50:8090/dicom` with HTTPS enabled. The viewer checks the Host header against the receiving IP and port.

- **HTTPS:** Set `viewer_https` to `true`. Place `dicomView.crt` and `dicomView.key` beside the active JSON file. The certificate must cover the server IP and be trusted by the client. Grant the service account read access to the private key and restrict other access.
- **HTTP:** Setting `viewer_https` to `false` requires no certificate. Use `http://` in the URL. HTTP exposes credentials and patient data in transit. Use it only for isolated testing with non-sensitive data.
- The Python-to-Orthanc connection uses HTTP even when browser HTTPS is enabled. Prefer running both services on the same host with `orthanc_ip` set to `127.0.0.1`.

Restart after changing settings.

```bash
sudo systemctl restart dicomview
```

## 6. Optional classic Orthanc Explorer button

The [Chromium extension](orthanc-button/) adds **Open DicomView study list** below **Open OHIF study list** on the classic Explorer lookup page. Install it on each workstation that needs the shortcut.

1. In `orthanc-button/manifest.json`, replace `localhost` in the match pattern with the Orthanc host. Match the protocol used by Explorer. Leave the port out of this pattern.
2. In `orthanc-button/button.js`, adjust the Orthanc port check and set `button.href` to the viewer URL reachable from that workstation.
3. Open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select the `orthanc-button` directory.
4. Reload classic Orthanc Explorer at `http://localhost:8042/app/explorer.html` or your configured address.

If the OHIF button is absent or its label differs, use the direct viewer link. The extension does not modify Orthanc or add a button to Explorer 2.

## 7. Update and troubleshoot

From the repository on the server, update the installed application while retaining the server JSON file.

```bash
git pull --ff-only
npm ci
npm run build
sudo cp -r dist viewer.py requirements.txt /opt/DicomView/
sudo /opt/DicomView/.venv/bin/python -m pip install -r /opt/DicomView/requirements.txt
sudo systemctl restart dicomview
sudo journalctl -u dicomview -n 40 --no-pager
```

| Symptom | Check |
| --- | --- |
| Connection refused | Service status, listening IP, port and firewall. |
| 401 or repeated sign-in | Orthanc account and REST access permissions. |
| 403 | Use the server IP and correct port. Check Orthanc permissions. |
| 502 or missing images | Orthanc reachability, series availability, decoder dependencies and service logs. |
| Old settings still active | Check the higher-priority file in `/etc/orthanc/` and restart the service. |

## Development checks

```bash
npm run lint
npm run type-check
npm test
npm run build
.venv/bin/python -B -c 'import viewer'
```

## Open multiple studies from DicomCloud

Use one repeated `StudyInstanceUIDs` parameter per DICOM Study Instance UID. Use the UID from DICOM tag (0020,000D), not an Orthanc resource ID. For an existing OHIF link, change the pathname to `/dicom/viewer` and preserve the repeated query parameters.

```text
/dicom/viewer?StudyInstanceUIDs=1.2.3.4&StudyInstanceUIDs=1.2.3.5
```

The viewer opens the newest matching study and loads series on demand when you change the study selector. Missing or ambiguous UIDs and mixed Orthanc parent patients are rejected. Single-study links at `/dicom/viewer/<OrthancStudyID>` still work. Rebuild the frontend, deploy both dist and viewer.py, and restart the service. If a proxy routes viewer URLs, forward the path without a trailing ID and retain the entire query string.

This link selects studies within an authenticated archive session. It does not restrict archive access or create a patient sharing token. Enforce patient access on the server before sharing externally.
