export type Study = {
  receivedAt?: string
  studyUID?: string
  patientKey?: string
  id: string
  patientName: string
  title: string
  date: string
  count: number
}
export async function get<T>(path: string): Promise<T> {
  const r = await fetch('/api/' + path)
  if (r.status === 401) throw Error('Sign in to Orthanc to view studies')
  if (r.status === 403) throw Error('Access denied by Orthanc')
  if (!r.ok) throw Error('Cannot connect to Orthanc')
  return r.json()
}
export function date(value: string) {
  return value.replace(/^(....)(..)(..)$/, '$1-$2-$3')
}
