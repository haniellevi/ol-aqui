// Símbolo aprovado em 14/12/2026. Coordenadas da proposta 01.
export const feira = (tinta, fundo, pin) => `
      <path fill="${tinta}" d="M13 27Q15 18 26 18H86Q97 18 99 27L111 61Q111 80 93 80Q80 80 75 67Q71 80 56 80Q41 80 37 67Q32 80 19 80Q1 80 1 61Z"/>
      <path fill="${tinta}" d="M10 86Q19 90 28 86V110H84V86Q93 90 102 86V118Q102 128 92 128H20Q10 128 10 118Z"/>
      <g transform="translate(56 41) scale(0.7)">
  <path fill="${pin}" d="M0 40C-6 31-21 14-21 0a21 21 0 1 1 42 0C21 14 6 31 0 40Z"/>
  <circle r="8" fill="${fundo}"/>
</g>`;
