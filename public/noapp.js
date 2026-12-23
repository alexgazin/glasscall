// "Обновить" on the note that the page did not load completely (see #noapp in index.html): what stands after "#" in the address stays (an invitation, a call that moves here); a plain link to this page would drop it
document.querySelector('#noapp a')?.addEventListener('click', (e) => { e.preventDefault(); location.reload(); });
