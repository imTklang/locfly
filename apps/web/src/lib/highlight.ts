const strip = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Divide `text` em [antes, trecho, depois] onde o trecho é a 1ª ocorrência de `query` ignorando acento e caixa
 * (preferindo o início de uma palavra). Sem ocorrência, devolve o texto inteiro em `antes`.
 */
export function splitMatch(text: string, query: string): [string, string, string] {
  const q = strip(query).toLowerCase().trim();
  if (!q) return [text, '', ''];
  // índice da letra original de cada letra do texto normalizado (acentos podem virar 1 letra só)
  const plain: string[] = [];
  const origin: number[] = [];
  [...text].forEach((ch, i) => {
    for (const c of strip(ch).toLowerCase()) { plain.push(c); origin.push(i); }
  });
  const hay = plain.join('');
  let at = -1;
  for (let from = 0; ; ) {
    const i = hay.indexOf(q, from);
    if (i < 0) break;
    if (at < 0) at = i;
    if (i === 0 || /[\s\-(/]/.test(hay[i - 1]!)) { at = i; break; } // prefere começo de palavra
    from = i + 1;
  }
  if (at < 0) return [text, '', ''];
  const chars = [...text];
  const start = origin[at]!;
  const end = origin[at + q.length - 1]! + 1;
  return [chars.slice(0, start).join(''), chars.slice(start, end).join(''), chars.slice(end).join('')];
}
