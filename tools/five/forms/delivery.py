"""Host hooks for the audited Paperwork c8a652d production build."""
from pathlib import Path


def adapt(code):
    def replace(before, after):
        nonlocal code
        if code.count(before) != 1:
            raise ValueError("Review the Paperwork export integration " + before[:40])
        code = code.replace(before, after)

    # At the top a short cover can end before the 45% scroll anchor.
    # Keep explicit jumps intact when more than one sheet fits on screen.
    replace('l=t>=DR.scrollHeight-2&&e>0?n.at(-1):n.find(',
            'l=e<=0?n[0]:t>=DR.scrollHeight-2?n.at(-1):n.find(')

    # main.ts, download-original, page-png and save(). Keep native form
    # appearances and the completed file produced by the upstream exporter.
    replace('Z(`download-original`).onclick=()=>', 'Z(`download-original`).onclick=async()=>')
    replace('try{t.click()}finally{t.remove()',
            'try{await deliverPaperwork(t.download,Q.bytes)}catch(error){vB.hidePopover();gB(error.message,true);return}finally{t.remove()')
    replace('d.click(),gB(`Page `', 'await deliverPaperwork(d.download,u),gB(`Page `')
    replace('else i.click(),uB=JSON.stringify(n)',
            'else await deliverPaperwork(i.download,r),uB=JSON.stringify(n)')
    replace('Download started. You can also open the completed PDF from More.',
            'Download started. Check Downloads for the completed PDF.')
    # Clear the last preview closure at the same time as its object URL.
    replace('dB&&=(URL.revokeObjectURL(dB),``)', 'dB&&=(X(`open-completed`).onclick=null,URL.revokeObjectURL(dB),``)')
    replace('i.download=Q.name.replace(/\\.pdf$/i,``)+`-completed.pdf`,e){',
            'i.download=Q.name.replace(/\\.pdf$/i,``)+`-completed.pdf`,attachPaperworkPreview(X(`open-completed`),i.download,r,Q.viewports.length,qR),e){')
    replace('e.src=dB,document.body.append(e),$z=!0', 'e.src=dB,mountPrintFrame(e),$z=!0')
    replace('`The completed PDF is prepared. A print dialog may still need your confirmation.`',
            '(printFrameBlocked?printAdvice:`The completed PDF is prepared. A print dialog may still need your confirmation.`)')
    # Keep the browser print action and alternate link. The host can save
    # the exact same bytes when a sandbox cannot display a PDF in a new tab.
    replace('Completed PDF prepared for printing. If no print dialog appears, open it and use your browser’s Print action. Paperwork cannot confirm that a printer produced a page.',
            'If no print dialog appears, save this PDF and print it from your device.')
    replace('label:`Open completed PDF to print`,href:dB}:void 0})',
            'label:`Preview print file`,href:dB}:void 0});offerPrintFile(X(`status`),i.download,r,Q.viewports.length,qR)')
    # organiser.ts and copy-preview.ts. Both the direct and reviewed path
    # must check the same result before releasing the unsaved-pages guard.
    replace('`-copy.pdf`,o=()=>{let e=URL.createObjectURL(new Blob([i],{type:`application/pdf`})),n=document.createElement(`a`);n.href=e,n.download=a,n.click(),setTimeout(()=>URL.revokeObjectURL(e),6e4),',
            '`-copy.pdf`,o=async()=>{await deliverPaperwork(a,i);')
    replace('qR(i,t,a,o,rz.pages)):o()', 'qR(i,t,a,o,rz.pages)):await o()')
    replace('GR.onclick=()=>{r(),BR.close()}', 'GR.onclick=()=>downloadPagePlan(BR,GR,r)')
    replace('BR.onclose=()=>{s++', 'BR.onclose=()=>{BR.querySelector("#copy-delivery-error")?.remove();s++')
    return Path(__file__).with_suffix('.js').read_text() + '\n' + code
