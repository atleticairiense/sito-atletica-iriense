export default function () {
  const now = new Date();
  return {
    versione: now.getTime().toString(36),
    anno: now.getFullYear(),
    oggi: now.toISOString().slice(0, 10),
  };
}
