if (location.port === '8042') {
  function insertButton() {
    const page = window.document?.querySelector('#lookup')
    if (!page || page.querySelector('#dicomview-list')) return
    const original = [...page.querySelectorAll('a')].find(
      a => a.textContent.trim() === 'Open OHIF study list'
    )
    if (!original) return
    const button = original.cloneNode(true)
    button.id = 'dicomview-list'
    button.href = 'http://localhost:8090/dicom'
    button.target = '_blank'
    button.rel = 'noopener noreferrer external'
    button.dataset.ajax = 'false'
    const label = button.querySelector('.ui-btn-text') || button
    label.textContent = 'Open DicomView study list'
    original.after(button)
  }

  new MutationObserver(insertButton).observe(document.body, {childList:true,subtree:true})
  insertButton()
}
