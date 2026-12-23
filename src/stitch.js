// Plays clips back to back onto a canvas and records picture and sound into one file (real time).
export async function stitch(blobs, onStage) {
  const vs = await Promise.all(blobs.map(async (b) => { const v = document.createElement('video'); v.src = URL.createObjectURL(b); v.playsInline = true; await new Promise((r, j) => { v.onloadeddata = r; v.onerror = () => j(new Error("One clip couldn't be read.")); }); return v; }));
  const c = document.createElement('canvas'); c.width = Math.max(...vs.map((v) => v.videoWidth)) & ~1; c.height = Math.max(...vs.map((v) => v.videoHeight)) & ~1; const g = c.getContext('2d');
  const ac = new AudioContext(); await ac.resume(); const out = ac.createMediaStreamDestination(); vs.forEach((v) => ac.createMediaElementSource(v).connect(out));
  const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  const rec = new MediaRecorder(new MediaStream([...c.captureStream(24).getVideoTracks(), ...out.stream.getAudioTracks()]), { mimeType: type, videoBitsPerSecond: 16e6 }); const parts = []; rec.ondataavailable = (e) => parts.push(e.data);
  const draw = (v) => { const k = Math.min(c.width / v.videoWidth, c.height / v.videoHeight); const w = v.videoWidth * k; const h = v.videoHeight * k; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.drawImage(v, (c.width - w) / 2, (c.height - h) / 2, w, h); };
  draw(vs[0]); rec.start(250);
  for (let i = 0; i < vs.length; i++) { onStage(`Joining clip ${i + 1} of ${vs.length}`); const v = vs[i]; let on = true; const loop = () => { if (on) { draw(v); requestAnimationFrame(loop); } }; const end = new Promise((r) => { v.onended = r; }); await v.play(); loop(); await end; on = false; }
  const done = new Promise((r) => { rec.onstop = r; }); rec.stop(); await done; ac.close(); vs.forEach((v) => URL.revokeObjectURL(v.src));
  return new Blob(parts, { type: type.split(';')[0] });
}
