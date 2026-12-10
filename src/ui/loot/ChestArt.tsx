/** The four chests as drawings. Colours come from the kind (loot.css), closed and open share the same body. */
import type { ChestKind } from '../../domain/loot';

export function ChestArt({ kind, open = false, size = 96 }: { kind: ChestKind; open?: boolean; size?: number | string }) {
  return (
    <svg class={`chest chest-${kind}${open ? ' open' : ''}`} viewBox="0 0 120 108" width={size} aria-hidden="true">
      <ellipse class="c-shadow" cx="60" cy="99" rx="52" ry="7" />
      {open && (
        <g class="c-backlid">
          <path class="c-wood-dark" d="M17 53 21 22Q60 4 99 22L103 53Z" />
          <path class="c-inside" d="M24 51 27 27Q60 13 93 27L96 51Z" />
          <path class="c-band" d="M17 53 21 22Q60 4 99 22L103 53H97L93.500 26Q60 11 26.500 26L23 53Z" />
        </g>
      )}
      <g class="c-body">
        <path class="c-wood" d="M16 52H104V89Q104 96 97 96H23Q16 96 16 89Z" />
        <path class="c-grain" d="M38 54V94M60 54V94M82 54V94" />
        <path class="c-band" d="M23 52H33V96H23ZM87 52H97V96H87Z" />
        <path class="c-band" d="M16 86H104V89Q104 96 97 96H23Q16 96 16 89Z" />
        <path class="c-shine" d="M25 54H27V94H25ZM89 54H91V94H89Z" />
      </g>
      {open ? (
        <g class="c-treasure">
          <ellipse class="c-glow" cx="60" cy="52" rx="43" ry="10" />
          {[
            [34, 52, 8],
            [47, 47, 9],
            [62, 49, 10],
            [76, 46, 8],
            [86, 52, 7],
            [54, 54, 8],
            [70, 55, 8],
          ].map(([x, y, r]) => (
            <g key={`${x}`}>
              <circle class="c-coin" cx={x} cy={y} r={r} />
              <circle class="c-coin-in" cx={x} cy={y} r={r! * 0.55} />
            </g>
          ))}
          <path class="c-band" d="M14 53H106V60H14Z" />
        </g>
      ) : (
        <g class="c-lid">
          <path class="c-wood" d="M14 55V41Q14 17 60 17T106 41V55Z" />
          <path class="c-grain" d="M18 35Q60 25 102 35" />
          <path class="c-band" d="M23 55V25Q27.500 22 33 21V55ZM87 55V21Q92.500 22 97 25V55Z" />
          <path class="c-band" d="M14 47H106V56H14Z" />
          <path class="c-shine" d="M22 33Q36 21 62 21L61 24Q38 25 25 36Z" />
          <path class="c-seam" d="M18 55H102" />
        </g>
      )}
      <g class="c-lock">
        <rect class="c-plate" x="49" y={open ? 62 : 45} width="22" height="22" rx="5" />
        <circle class="c-hole" cx="60" cy={open ? 71 : 54} r="3.500" />
        <path class="c-hole" d={open ? 'M58 72H62L63.500 80H56.500Z' : 'M58 55H62L63.500 63H56.500Z'} />
      </g>
    </svg>
  );
}
