import React from 'react';
import { BirthdayCakeConfig } from '../types/barnhem';
import {
  BIRTHDAY_CAKE_FLAVORS,
  BIRTHDAY_CAKE_FROSTINGS,
  BIRTHDAY_CAKE_PLATES,
} from '../utils/birthday';

interface BirthdayCakeSvgProps {
  cake: BirthdayCakeConfig;
  sizeClass?: string;
}

export const BirthdayCakeSvg: React.FC<BirthdayCakeSvgProps> = ({
  cake,
  sizeClass = 'w-40 h-36',
}) => {
  const flavorInfo =
    BIRTHDAY_CAKE_FLAVORS.find((f) => f.id === cake.flavor) ?? BIRTHDAY_CAKE_FLAVORS[0];
  const frostingInfo =
    BIRTHDAY_CAKE_FROSTINGS.find((f) => f.id === cake.frosting) ?? BIRTHDAY_CAKE_FROSTINGS[0];
  const plateInfo =
    BIRTHDAY_CAKE_PLATES.find((p) => p.id === cake.plateStyle) ?? BIRTHDAY_CAKE_PLATES[0];

  const candleCount = Math.max(1, Math.min(12, Math.round(cake.candleCount || 5)));
  const candleSpan = Math.min(82, Math.max(24, (candleCount - 1) * 9));
  const startX = 110 - candleSpan / 2;
  const candleXs = Array.from({ length: candleCount }, (_, i) =>
    candleCount === 1 ? 110 : startX + (candleSpan * i) / (candleCount - 1)
  );

  const stripePalette = ['#FF9BB3', '#8FD9CE', '#FFD670', '#B6D9F7', '#D6BDF7'];

  const renderToppingItems = () => {
    const spots = [
      { x: 74, y: 74 },
      { x: 92, y: 77 },
      { x: 110, y: 74 },
      { x: 128, y: 77 },
      { x: 146, y: 74 },
    ];
    const lowerSpots = [
      { x: 54, y: 121 },
      { x: 82, y: 125 },
      { x: 110, y: 123 },
      { x: 138, y: 125 },
      { x: 166, y: 121 },
    ];

    if (cake.topping === 'berries') {
      return (
        <g>
          {spots.map((p, idx) => (
            <g key={`berry-${idx}`} transform={`translate(${p.x}, ${p.y})`}>
              <ellipse cx="0" cy="2" rx="5.2" ry="6.2" fill="#E84A67" stroke="#A1243E" strokeWidth="1.2" />
              <circle cx="-1.5" cy="1" r="0.7" fill="#FFE08A" />
              <circle cx="1.6" cy="3.2" r="0.7" fill="#FFE08A" />
              <path d="M-4 -3.2 Q0 -7 4 -3.2 Q0 -1.5 -4 -3.2 Z" fill="#4BA86B" />
            </g>
          ))}
          {lowerSpots.map((p, idx) => (
            <circle
              key={`blue-${idx}`}
              cx={p.x}
              cy={p.y}
              r="3.2"
              fill={idx % 2 === 0 ? '#5C77B8' : '#E84A67'}
              stroke="#FFFFFF"
              strokeWidth="1"
            />
          ))}
        </g>
      );
    }

    if (cake.topping === 'cherry') {
      return (
        <g>
          {spots.map((p, idx) => (
            <g key={`cherry-${idx}`} transform={`translate(${p.x}, ${p.y})`}>
              <path d="M0 -1 Q2 -8 6 -10" stroke="#4D8C57" strokeWidth="1.5" fill="none" strokeLinecap="round" />
              <circle cx="0" cy="1.5" r="5" fill="#D92D4E" stroke="#8F1730" strokeWidth="1.2" />
              <circle cx="-1.5" cy="0" r="1.4" fill="#FF9EB2" />
            </g>
          ))}
        </g>
      );
    }

    if (cake.topping === 'stars') {
      return (
        <g>
          {[...spots, ...lowerSpots].map((p, idx) => (
            <g key={`star-${idx}`} transform={`translate(${p.x}, ${p.y}) scale(0.85)`}>
              <polygon
                points="0,-6 1.8,-1.8 6.2,-1.5 2.8,1.5 3.9,5.8 0,3.3 -3.9,5.8 -2.8,1.5 -6.2,-1.5 -1.8,-1.8"
                fill={idx % 2 === 0 ? '#FFD452' : '#FFE885'}
                stroke="#C98A16"
                strokeWidth="1"
              />
            </g>
          ))}
        </g>
      );
    }

    if (cake.topping === 'hearts') {
      return (
        <g>
          {[...spots, ...lowerSpots].map((p, idx) => (
            <path
              key={`heart-${idx}`}
              transform={`translate(${p.x}, ${p.y}) scale(0.78)`}
              d="M0 5 C-6 0 -8 -5 -4 -7 C-1.5 -8.2 0 -5.5 0 -4.5 C0 -5.5 1.5 -8.2 4 -7 C8 -5 6 0 0 5 Z"
              fill={idx % 2 === 0 ? '#FF6B93' : '#FFA6BE'}
              stroke="#BA3459"
              strokeWidth="1"
            />
          ))}
        </g>
      );
    }

    if (cake.topping === 'choco_chips') {
      return (
        <g>
          {[...spots, ...lowerSpots].map((p, idx) => (
            <g key={`chip-${idx}`} transform={`translate(${p.x}, ${p.y})`}>
              <path d="M-4 3 Q0 -6 4 3 Z" fill="#593528" stroke="#3D2218" strokeWidth="1" />
              <circle cx="4" cy="2" r="2.2" fill="#8C5843" />
            </g>
          ))}
        </g>
      );
    }

    // sprinkles (default)
    return (
      <g>
        {[
          { x: 70, y: 74, r: -25, c: '#FF6B93' },
          { x: 83, y: 79, r: 20, c: '#5EC4B6' },
          { x: 96, y: 73, r: 35, c: '#F5B82E' },
          { x: 110, y: 78, r: -15, c: '#79AEE8' },
          { x: 124, y: 73, r: 28, c: '#B48CE8' },
          { x: 138, y: 78, r: -30, c: '#FF6B93' },
          { x: 150, y: 74, r: 15, c: '#5EC4B6' },
          { x: 56, y: 122, r: 22, c: '#F5B82E' },
          { x: 80, y: 126, r: -20, c: '#FF6B93' },
          { x: 110, y: 124, r: 15, c: '#5EC4B6' },
          { x: 136, y: 127, r: -28, c: '#B48CE8' },
          { x: 162, y: 122, r: 30, c: '#79AEE8' },
        ].map((sp, idx) => (
          <rect
            key={`spr-${idx}`}
            x={sp.x - 3.5}
            y={sp.y - 1.4}
            width="7"
            height="2.8"
            rx="1.4"
            fill={sp.c}
            transform={`rotate(${sp.r} ${sp.x} ${sp.y})`}
          />
        ))}
      </g>
    );
  };

  return (
    <svg
      viewBox="0 0 220 190"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={sizeClass}
      role="img"
      aria-label={cake.customMessage || 'Birthday Cake'}
    >
      {/* Soft ambient celebration sparkles */}
      <circle cx="28" cy="54" r="3" fill="#FFD670" opacity="0.8" />
      <circle cx="192" cy="48" r="3.2" fill="#FF9BB3" opacity="0.8" />
      <circle cx="38" cy="112" r="2.2" fill="#8FD9CE" opacity="0.85" />
      <circle cx="185" cy="115" r="2.5" fill="#C9B0F5" opacity="0.85" />

      {/* Cake Stand & Plate */}
      <path d="M90 164 L130 164 L136 178 Q110 183 84 178 Z" fill={plateInfo.rimHex} opacity="0.85" />
      <ellipse cx="110" cy="162" rx="84" ry="13" fill={plateInfo.fillHex} stroke={plateInfo.rimHex} strokeWidth="3" />
      <ellipse cx="110" cy="160" rx="70" ry="7" fill="#FFFFFF" opacity="0.45" />

      {/* Bottom Tier */}
      <rect
        x="42"
        y="112"
        width="136"
        height="48"
        rx="14"
        fill={flavorInfo.baseHex}
        stroke={flavorInfo.shadeHex}
        strokeWidth="2.5"
      />
      {cake.flavor === 'rainbow' ? (
        <g>
          <rect x="44" y="122" width="132" height="8" fill="#FFF1B8" />
          <rect x="44" y="131" width="132" height="8" fill="#BFEAF5" />
          <rect x="44" y="140" width="132" height="8" fill="#D8C8F8" />
        </g>
      ) : (
        <rect x="44" y="133" width="132" height="7" fill={flavorInfo.layerHex} opacity="0.85" />
      )}

      {/* Bottom Tier Frosting Drip */}
      <path
        d="M42 118 Q42 108 55 108 L165 108 Q178 108 178 118 L178 126 Q170 135 162 125 Q154 139 145 126 Q136 138 126 125 Q116 140 107 126 Q97 137 88 125 Q79 139 70 126 Q60 137 52 126 Q46 133 42 126 Z"
        fill={frostingInfo.icingHex}
        stroke={frostingInfo.outlineHex}
        strokeWidth="2"
      />

      {/* Top Tier */}
      <rect
        x="62"
        y="66"
        width="96"
        height="44"
        rx="13"
        fill={flavorInfo.baseHex}
        stroke={flavorInfo.shadeHex}
        strokeWidth="2.5"
      />
      {cake.flavor === 'rainbow' ? (
        <g>
          <rect x="64" y="79" width="92" height="7" fill="#FFF1B8" />
          <rect x="64" y="88" width="92" height="7" fill="#BFEAF5" />
        </g>
      ) : (
        <rect x="64" y="87" width="92" height="6" fill={flavorInfo.layerHex} opacity="0.85" />
      )}

      {/* Top Tier Frosting Drip */}
      <path
        d="M62 72 Q62 62 74 62 L146 62 Q158 62 158 72 L158 79 Q151 89 143 79 Q135 91 127 79 Q118 90 110 79 Q101 91 93 79 Q84 90 76 79 Q69 88 62 79 Z"
        fill={frostingInfo.icingHex}
        stroke={frostingInfo.outlineHex}
        strokeWidth="2"
      />
      <ellipse cx="110" cy="65" rx="44" ry="6" fill={frostingInfo.highlightHex} opacity="0.6" />

      {/* Toppings on both tiers */}
      {renderToppingItems()}

      {/* Cute Ribbon Bow accent on Bottom Tier front */}
      <g transform="translate(110, 146)">
        <path d="M0 0 C-10 -8 -16 -2 -12 5 C-8 9 -2 4 0 1 Z" fill="#FF8DA8" stroke="#C44C6D" strokeWidth="1.4" />
        <path d="M0 0 C10 -8 16 -2 12 5 C8 9 2 4 0 1 Z" fill="#FF8DA8" stroke="#C44C6D" strokeWidth="1.4" />
        <circle cx="0" cy="0.5" r="3.4" fill="#FFD452" stroke="#C44C6D" strokeWidth="1.4" />
      </g>

      {/* Candles */}
      {candleXs.map((cx, idx) => {
        const fillCol =
          cake.candleStyle === 'classic'
            ? '#FFF2B2'
            : stripePalette[idx % stripePalette.length];
        const strokeCol =
          cake.candleStyle === 'classic' ? '#D4A537' : '#5E4E45';
        return (
          <g key={`candle-${idx}`} transform={`translate(${cx}, 63)`}>
            {/* Candle body */}
            <rect
              x="-3"
              y="-26"
              width="6"
              height="26"
              rx="2.5"
              fill={fillCol}
              stroke={strokeCol}
              strokeWidth="1.3"
            />
            {cake.candleStyle === 'pastel_stripes' && (
              <>
                <line x1="-2.5" y1="-19" x2="2.5" y2="-22" stroke="#FFFFFF" strokeWidth="1.6" />
                <line x1="-2.5" y1="-11" x2="2.5" y2="-14" stroke="#FFFFFF" strokeWidth="1.6" />
              </>
            )}
            {cake.candleStyle === 'star_candles' && (
              <polygon
                points="0,-31 1.6,-27.5 5.2,-27.2 2.4,-24.8 3.2,-21.4 0,-23.2 -3.2,-21.4 -2.4,-24.8 -5.2,-27.2 -1.6,-27.5"
                fill="#FFD452"
                stroke="#C98A16"
                strokeWidth="0.9"
              />
            )}
            {/* Wick */}
            <line
              x1="0"
              y1={cake.candleStyle === 'star_candles' ? -31 : -26}
              x2="0"
              y2={cake.candleStyle === 'star_candles' ? -35 : -30}
              stroke="#4A382E"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
            {/* Flame or soft blown-out puff */}
            {cake.candlesLit ? (
              <g
                transform={`translate(0, ${
                  cake.candleStyle === 'star_candles' ? -35 : -30
                })`}
              >
                <ellipse cx="0" cy="-5" rx="5.5" ry="7.5" fill="#FFE875" opacity="0.45" />
                <path
                  d="M0 0 C-3.6 -2 -3.4 -7.5 0 -11 C3.4 -7.5 3.6 -2 0 0 Z"
                  fill="#FF9838"
                />
                <path
                  d="M0 -1 C-1.8 -2.5 -1.6 -6 0 -8 C1.6 -6 1.8 -2.5 0 -1 Z"
                  fill="#FFF59D"
                />
              </g>
            ) : (
              <g
                transform={`translate(0, ${
                  cake.candleStyle === 'star_candles' ? -36 : -31
                })`}
                opacity="0.55"
              >
                <path
                  d="M0 0 Q-3 -4 1 -8 Q4 -11 0 -14"
                  stroke="#9B8D85"
                  strokeWidth="1.4"
                  fill="none"
                  strokeLinecap="round"
                />
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
};
