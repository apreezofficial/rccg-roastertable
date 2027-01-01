import { fillTitle, type RosterDoc } from './roster';

const fileName = (doc: RosterDoc) => fillTitle(doc.title, doc.year, doc.month).replace(/[^\p{L}\p{N}]+/gu, ' ').trim() || 'Roster';

async function picture(node: HTMLElement, doc: RosterDoc) {
  const { toCanvas } = await import('html-to-image');
  await document.fonts.ready;
  const options = { pixelRatio: 2.5, backgroundColor: doc.style.colors.paper, width: node.offsetWidth, height: node.offsetHeight };
  // Safari can miss fonts on the first pass.
  await toCanvas(node, options);
  return toCanvas(node, options);
}

export async function saveImage(node: HTMLElement, doc: RosterDoc) {
  const canvas = await picture(node, doc);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('The picture could not be made.');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = `${fileName(doc)}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

export async function savePdf(node: HTMLElement, doc: RosterDoc) {
  const [{ jsPDF }, canvas] = await Promise.all([import('jspdf'), picture(node, doc)]);
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const scale = Math.min(281 / canvas.width, 194 / canvas.height);
  const [w, h] = [canvas.width * scale, canvas.height * scale];
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', (297 - w) / 2, (210 - h) / 2, w, h);
  pdf.save(`${fileName(doc)}.pdf`);
}

/** Shrinks a screenshot before upload. Drawing it again also drops hidden details such as location. */
export async function shrinkPicture(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('That picture could not be opened. Use a JPG or PNG.');
  });
  const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.88);
}
