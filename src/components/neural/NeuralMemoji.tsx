import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  AiOrbState,
  MemojiExpression,
  MemojiGender,
} from '@/stores/useUiPreferences';
import { NeuralOrb } from '@/components/neural/NeuralOrb';

interface NeuralMemojiProps {
  gender: MemojiGender;
  expression: MemojiExpression;
  orbState?: AiOrbState;
  size?: number;
  bubble?: string | null;
  interactive?: boolean;
  showOrb?: boolean;
  onClick?: () => void;
  className?: string;
}

const CLICK_REACTIONS: Array<{ expr: MemojiExpression; msg: string }> = [
  { expr: 'happy', msg: 'Keep going! You got this.' },
  { expr: 'encouraging', msg: 'Small steps build big mastery.' },
  { expr: 'surprised', msg: 'Ooh! Ready for a quick quiz?' },
  { expr: 'happy', msg: 'Ask me anything anytime!' },
  { expr: 'encouraging', msg: 'Stay focused, stay curious.' },
];

/**
 * Floating 3D-style Apple-inspired Memoji HEAD/FACE ONLY.
 * Strictly no body, torso, hands, or hoodie.
 * Features mouse-tracking eye gaze, 3D head tilt, natural blinking,
 * hover proximity reaction, click wink/expressions, and Siri/Gemini AI orb.
 */
export function NeuralMemoji({
  gender,
  expression,
  orbState = 'idle',
  size = 176,
  bubble = null,
  interactive = true,
  showOrb = true,
  onClick,
  className = '',
}: NeuralMemojiProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [gaze, setGaze] = useState({ x: 0, y: 0 });
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [isBlinking, setIsBlinking] = useState(false);
  const [isWinking, setIsWinking] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [tempExpr, setTempExpr] = useState<MemojiExpression | null>(null);
  const [tempBubble, setTempBubble] = useState<string | null>(null);
  const [speakFrame, setSpeakFrame] = useState(0);
  const reactionIdxRef = useRef(0);
  const resetTimerRef = useRef<number | null>(null);

  const effectiveExpression: MemojiExpression =
    tempExpr ?? (hovered && expression === 'neutral' ? 'happy' : expression);
  const displayBubble = tempBubble ?? bubble;

  // Natural blinking loop
  useEffect(() => {
    let timeoutId: number;
    const scheduleBlink = () => {
      const delay = 2600 + Math.random() * 2800;
      timeoutId = window.setTimeout(() => {
        setIsBlinking(true);
        window.setTimeout(() => {
          setIsBlinking(false);
          // Occasional double blink
          if (Math.random() < 0.22) {
            window.setTimeout(() => {
              setIsBlinking(true);
              window.setTimeout(() => setIsBlinking(false), 120);
            }, 140);
          }
          scheduleBlink();
        }, 145);
      }, delay);
    };
    scheduleBlink();
    return () => window.clearTimeout(timeoutId);
  }, []);

  // Speaking mouth animation
  useEffect(() => {
    if (effectiveExpression !== 'speaking') {
      setSpeakFrame(0);
      return;
    }
    const id = window.setInterval(() => {
      setSpeakFrame((f) => (f + 1) % 4);
    }, 150);
    return () => window.clearInterval(id);
  }, [effectiveExpression]);

  // Global mouse tracking for eye gaze & subtle 3D head tilt
  useEffect(() => {
    if (!interactive) return;
    const handleMove = (e: MouseEvent) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);

      const maxGaze = 4.2;
      const norm = Math.max(dist, 120);
      const gx = Math.max(-maxGaze, Math.min(maxGaze, (dx / norm) * maxGaze * 1.4));
      const gy = Math.max(-3.0, Math.min(3.0, (dy / norm) * 3.0 * 1.3));
      setGaze({ x: gx, y: gy });

      // Gentle 3D head tilt
      const ry = Math.max(-10, Math.min(10, (dx / Math.max(rect.width * 2.2, 240)) * 10));
      const rx = Math.max(-8, Math.min(8, -(dy / Math.max(rect.height * 2.2, 240)) * 8));
      setTilt({ rx, ry });

      setHovered(dist < rect.width * 0.9);
    };

    window.addEventListener('mousemove', handleMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMove);
  }, [interactive]);

  // Thinking gaze looks slightly upward-right naturally
  const pupilX = effectiveExpression === 'thinking' ? 2.4 + gaze.x * 0.35 : gaze.x;
  const pupilY = effectiveExpression === 'thinking' ? -2.2 + gaze.y * 0.35 : gaze.y;

  const handleTap = useCallback(() => {
    if (!interactive) return;
    const next = CLICK_REACTIONS[reactionIdxRef.current % CLICK_REACTIONS.length];
    reactionIdxRef.current += 1;

    setIsWinking(true);
    setTempExpr(next.expr);
    setTempBubble(next.msg);

    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    window.setTimeout(() => setIsWinking(false), 620);
    resetTimerRef.current = window.setTimeout(() => {
      setTempExpr(null);
      setTempBubble(null);
    }, 3200);

    onClick?.();
  }, [interactive, onClick]);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current);
    };
  }, []);

  // Eyebrow transform per expression
  const browTransform = (() => {
    switch (effectiveExpression) {
      case 'surprised':
        return { left: 'translate(0, -4) rotate(-5 74 86)', right: 'translate(0, -4) rotate(5 126 86)' };
      case 'thinking':
        return { left: 'translate(0, 1) rotate(5 74 86)', right: 'translate(0, -4.5) rotate(-7 126 86)' };
      case 'listening':
        return { left: 'translate(0, -2.5) rotate(-3 74 86)', right: 'translate(0, -2.5) rotate(3 126 86)' };
      case 'encouraging':
        return { left: 'translate(0, -2) rotate(-6 74 86)', right: 'translate(0, -2) rotate(6 126 86)' };
      case 'happy':
      case 'speaking':
        return { left: 'translate(0, -1.5) rotate(-2 74 86)', right: 'translate(0, -1.5) rotate(2 126 86)' };
      default:
        return { left: 'translate(0, 0)', right: 'translate(0, 0)' };
    }
  })();

  const leftClosed = isBlinking || (isWinking && effectiveExpression !== 'surprised');
  const rightClosed = isBlinking;
  const happyCheeks =
    effectiveExpression === 'happy' ||
    effectiveExpression === 'encouraging' ||
    effectiveExpression === 'speaking' ||
    hovered;

  const isFemale = gender === 'female';
  const idPrefix = `memoji-${gender}`;

  // Mouth path per expression
  const renderMouth = () => {
    if (effectiveExpression === 'speaking') {
      const openH = [5, 11, 8, 13][speakFrame];
      return (
        <g>
          <path
            d={`M85 135 Q100 ${136 + openH * 0.4} 115 135 Q113 ${136 + openH + 5} 100 ${136 + openH + 6} Q87 ${136 + openH + 5} 85 135 Z`}
            fill="#6E2D38"
          />
          <path
            d="M88 135.5 Q100 137.5 112 135.5 Q110 139 100 139.2 Q90 139 88 135.5 Z"
            fill="#FFFFFF"
            opacity={0.92}
          />
          <ellipse cx="100" cy={137 + openH * 0.72} rx="7.5" ry={Math.max(2.5, openH * 0.3)} fill="#E27A8B" opacity={0.85} />
        </g>
      );
    }

    if (effectiveExpression === 'surprised') {
      return (
        <g>
          <ellipse cx="100" cy="139" rx="7.5" ry="9.5" fill="#6E2D38" />
          <ellipse cx="100" cy="142.5" rx="4.8" ry="3.4" fill="#D97383" opacity={0.75} />
        </g>
      );
    }

    if (effectiveExpression === 'thinking') {
      return (
        <g>
          <path
            d="M90 139 Q100 136 109 138.5"
            stroke="#9C5757"
            strokeWidth="3.2"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M92 141.5 Q101 139.8 107 141.2"
            stroke="#E3A39B"
            strokeWidth="1.4"
            strokeLinecap="round"
            fill="none"
            opacity={0.6}
          />
        </g>
      );
    }

    if (effectiveExpression === 'listening') {
      return (
        <path
          d="M87 137 Q100 144 113 137"
          stroke="#A85E62"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
      );
    }

    if (effectiveExpression === 'happy' || effectiveExpression === 'encouraging') {
      return (
        <g>
          {/* Soft warm wide smile with slight glossy highlight */}
          <path
            d="M81 133 Q100 149 119 133 Q115 147.5 100 148 Q85 147.5 81 133 Z"
            fill="#7B3540"
          />
          <path
            d="M84 134 Q100 141.5 116 134 Q113.5 138.5 100 139 Q86.5 138.5 84 134 Z"
            fill="#FFFFFF"
            opacity={0.95}
          />
          <path
            d="M91 144.5 Q100 141 109 144.5 Q100 148.5 91 144.5 Z"
            fill="#E07D8F"
            opacity={0.85}
          />
          <path
            d="M88 150.5 Q100 153.5 112 150.5"
            stroke="#D9988A"
            strokeWidth="1.4"
            strokeLinecap="round"
            fill="none"
            opacity={0.55}
          />
        </g>
      );
    }

    // Neutral friendly closed smile
    return (
      <g>
        <path
          d="M84 136 Q100 146 116 136"
          stroke="#A76263"
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M91 144 Q100 146.8 109 144"
          stroke="#DE9F92"
          strokeWidth="1.4"
          strokeLinecap="round"
          fill="none"
          opacity={0.6}
        />
      </g>
    );
  };

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex flex-col items-center justify-center select-none ${className}`}
      style={{ perspective: '700px' }}
    >
      {/* Contextual Speech Bubble */}
      {displayBubble && (
        <div
          className="neural-glass animate-neural-bubble absolute -top-5 -right-2 z-20 max-w-[190px] rounded-2xl rounded-bl-sm px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] shadow-lg sm:-right-8"
          style={{ pointerEvents: 'none' }}
        >
          {displayBubble}
        </div>
      )}

      {/* Main orb + floating head container */}
      <div
        className={`relative flex items-center justify-center ${
          interactive ? 'cursor-pointer' : ''
        }`}
        style={{ width: size, height: size }}
        onClick={handleTap}
        role={interactive ? 'button' : undefined}
        tabIndex={interactive ? 0 : undefined}
        aria-label={interactive ? `STUDYFORGE ${gender} AI Companion — click to interact` : undefined}
        onKeyDown={(e) => {
          if (interactive && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            handleTap();
          }
        }}
      >
        {showOrb && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <NeuralOrb state={orbState} size={size} />
          </div>
        )}

        {/* 3D Floating Head/Face ONLY */}
        <div
          className="animate-neural-float relative z-10 flex items-center justify-center transition-transform duration-150 ease-out"
          style={{
            width: size * 0.86,
            height: size * 0.86,
            transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) scale(${hovered ? 1.04 : 1})`,
            filter: 'drop-shadow(0 18px 26px rgba(10, 12, 24, 0.45))',
          }}
        >
          <svg
            viewBox="0 0 200 200"
            className="h-full w-full overflow-visible"
            aria-hidden="true"
          >
            <defs>
              {/* Soft 3D Skin Gradient */}
              <radialGradient id={`${idPrefix}-skin`} cx="44%" cy="38%" r="60%">
                <stop offset="0%" stopColor={isFemale ? '#FFE7D8' : '#FFE2CE'} />
                <stop offset="52%" stopColor={isFemale ? '#F6CDB6' : '#F2C3A7'} />
                <stop offset="86%" stopColor={isFemale ? '#E0AA91' : '#DA9D7E'} />
                <stop offset="100%" stopColor={isFemale ? '#C98E76' : '#C18163'} />
              </radialGradient>

              {/* Ambient purple-blue rim reflection */}
              <linearGradient id={`${idPrefix}-rim`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#93B4FF" stopOpacity="0.34" />
                <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0" />
                <stop offset="100%" stopColor="#8E72F5" stopOpacity="0.32" />
              </linearGradient>

              {/* Sculpted Hair Gradient */}
              <linearGradient id={`${idPrefix}-hair`} x1="20%" y1="0%" x2="80%" y2="100%">
                <stop offset="0%" stopColor="#4A3429" />
                <stop offset="48%" stopColor="#2F201A" />
                <stop offset="100%" stopColor="#1B120F" />
              </linearGradient>

              {/* Glossy Hair Highlight */}
              <linearGradient id={`${idPrefix}-hair-sheen`} x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0" />
                <stop offset="45%" stopColor="#D7B8A6" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
              </linearGradient>

              {/* Cheek Blush */}
              <radialGradient id={`${idPrefix}-blush`} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#F2858E" stopOpacity="0.58" />
                <stop offset="100%" stopColor="#F2858E" stopOpacity="0" />
              </radialGradient>

              {/* Deep Expressive Iris */}
              <radialGradient id={`${idPrefix}-iris`} cx="46%" cy="42%" r="55%">
                <stop offset="0%" stopColor="#7C543A" />
                <stop offset="55%" stopColor="#4A2F20" />
                <stop offset="100%" stopColor="#21130C" />
              </radialGradient>

              {/* Nose Bridge Highlight */}
              <linearGradient id={`${idPrefix}-nose`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FFF4EC" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#CC8E73" stopOpacity="0.45" />
              </linearGradient>

              {/* Sclera soft shadow */}
              <radialGradient id={`${idPrefix}-sclera`} cx="50%" cy="35%" r="65%">
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="78%" stopColor="#F3F0F5" />
                <stop offset="100%" stopColor="#DAD4DF" />
              </radialGradient>

              {/* Eye clip paths */}
              <clipPath id={`${idPrefix}-left-eye-clip`}>
                <ellipse cx="74" cy="103" rx="14.5" ry="15.5" />
              </clipPath>
              <clipPath id={`${idPrefix}-right-eye-clip`}>
                <ellipse cx="126" cy="103" rx="14.5" ry="15.5" />
              </clipPath>
            </defs>

            {/* Back Hair layer (Female wavy volume framing head only) */}
            {isFemale && (
              <g>
                <path
                  d="M44 96 C32 114, 30 144, 42 162 C50 174, 62 175, 68 164 L64 108 Z"
                  fill={`url(#${idPrefix}-hair)`}
                />
                <path
                  d="M156 96 C168 114, 170 144, 158 162 C150 174, 138 175, 132 164 L136 108 Z"
                  fill={`url(#${idPrefix}-hair)`}
                />
                <path
                  d="M46 78 C42 42, 68 22, 100 22 C132 22, 158 42, 154 78 L158 135 C158 158, 136 170, 100 170 C64 170, 42 158, 42 135 Z"
                  fill={`url(#${idPrefix}-hair)`}
                />
              </g>
            )}

            {/* Ears (with soft inner shade) */}
            <g>
              <ellipse cx="44" cy="107" rx="10" ry="14" fill={isFemale ? '#EBC0A8' : '#E5B297'} />
              <ellipse cx="45" cy="107" rx="5.2" ry="8.5" fill="#CF9378" opacity="0.55" />
              <ellipse cx="156" cy="107" rx="10" ry="14" fill={isFemale ? '#EBC0A8' : '#E5B297'} />
              <ellipse cx="155" cy="107" rx="5.2" ry="8.5" fill="#CF9378" opacity="0.55" />
            </g>

            {/* 3D Sculpted Head / Face Shape (strictly head only, rounded chin) */}
            <path
              d={
                isFemale
                  ? 'M100 44 C136 44, 154 68, 154 103 C154 140, 132 169, 100 169 C68 169, 46 140, 46 103 C46 68, 64 44, 100 44 Z'
                  : 'M100 42 C137 42, 156 66, 155 103 C154 141, 133 171, 100 171 C67 171, 46 141, 45 103 C44 66, 63 42, 100 42 Z'
              }
              fill={`url(#${idPrefix}-skin)`}
            />

            {/* Subtle purple/blue AI orb ambient rim light */}
            <path
              d={
                isFemale
                  ? 'M100 44 C136 44, 154 68, 154 103 C154 140, 132 169, 100 169 C68 169, 46 140, 46 103 C46 68, 64 44, 100 44 Z'
                  : 'M100 42 C137 42, 156 66, 155 103 C154 141, 133 171, 100 171 C67 171, 46 141, 45 103 C44 66, 63 42, 100 42 Z'
              }
              fill={`url(#${idPrefix}-rim)`}
            />

            {/* Soft Forehead Specular Highlight */}
            <ellipse cx="92" cy="68" rx="22" ry="11" fill="#FFFFFF" opacity="0.22" />

            {/* Soft Rosy Cheeks */}
            <ellipse
              cx="65"
              cy="125"
              rx="14"
              ry="9"
              fill={`url(#${idPrefix}-blush)`}
              opacity={happyCheeks ? 0.95 : 0.48}
              style={{ transition: 'opacity 0.25s ease' }}
            />
            <ellipse
              cx="135"
              cy="125"
              rx="14"
              ry="9"
              fill={`url(#${idPrefix}-blush)`}
              opacity={happyCheeks ? 0.95 : 0.48}
              style={{ transition: 'opacity 0.25s ease' }}
            />

            {/* Sculpted Eyebrows */}
            <path
              d={isFemale ? 'M59 86 Q74 79 88 85' : 'M57 86 Q73 77 89 85'}
              stroke="#312018"
              strokeWidth={isFemale ? '4.2' : '5.4'}
              strokeLinecap="round"
              fill="none"
              transform={browTransform.left}
              style={{ transition: 'transform 0.22s ease' }}
            />
            <path
              d={isFemale ? 'M112 85 Q126 79 141 86' : 'M111 85 Q127 77 143 86'}
              stroke="#312018"
              strokeWidth={isFemale ? '4.2' : '5.4'}
              strokeLinecap="round"
              fill="none"
              transform={browTransform.right}
              style={{ transition: 'transform 0.22s ease' }}
            />

            {/* Left Eye */}
            {leftClosed ? (
              <path
                d="M60 105 Q74 96 88 105"
                stroke="#2D1D16"
                strokeWidth="4.2"
                strokeLinecap="round"
                fill="none"
              />
            ) : (
              <g>
                {/* Eyelid shadow */}
                <ellipse cx="74" cy="102.5" rx="15.5" ry="16" fill="#C98A74" opacity="0.28" />
                <ellipse cx="74" cy="103" rx="14.5" ry="15.5" fill={`url(#${idPrefix}-sclera)`} />
                <g clipPath={`url(#${idPrefix}-left-eye-clip)`}>
                  <g
                    style={{
                      transform: `translate(${pupilX}px, ${pupilY}px)`,
                      transition: 'transform 0.08s ease-out',
                    }}
                  >
                    <circle cx="74" cy="103" r="9.4" fill={`url(#${idPrefix}-iris)`} />
                    <circle cx="74" cy="103" r="5.2" fill="#120B08" />
                    {/* Glossy catchlights */}
                    <circle cx="70.5" cy="99" r="3.1" fill="#FFFFFF" />
                    <circle cx="78" cy="106.5" r="1.4" fill="#FFFFFF" opacity="0.72" />
                  </g>
                </g>
                {/* Upper lash line */}
                <path
                  d={isFemale ? 'M58 99 Q74 85 90 99' : 'M59 99 Q74 87 89 99'}
                  stroke="#21140E"
                  strokeWidth={isFemale ? '3.8' : '2.8'}
                  strokeLinecap="round"
                  fill="none"
                />
                {isFemale && (
                  <path
                    d="M58 98 L54 94 M62 94 L59 89"
                    stroke="#21140E"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                )}
              </g>
            )}

            {/* Right Eye */}
            {rightClosed ? (
              <path
                d="M112 105 Q126 96 140 105"
                stroke="#2D1D16"
                strokeWidth="4.2"
                strokeLinecap="round"
                fill="none"
              />
            ) : (
              <g>
                <ellipse cx="126" cy="102.5" rx="15.5" ry="16" fill="#C98A74" opacity="0.28" />
                <ellipse cx="126" cy="103" rx="14.5" ry="15.5" fill={`url(#${idPrefix}-sclera)`} />
                <g clipPath={`url(#${idPrefix}-right-eye-clip)`}>
                  <g
                    style={{
                      transform: `translate(${pupilX}px, ${pupilY}px)`,
                      transition: 'transform 0.08s ease-out',
                    }}
                  >
                    <circle cx="126" cy="103" r="9.4" fill={`url(#${idPrefix}-iris)`} />
                    <circle cx="126" cy="103" r="5.2" fill="#120B08" />
                    <circle cx="122.5" cy="99" r="3.1" fill="#FFFFFF" />
                    <circle cx="130" cy="106.5" r="1.4" fill="#FFFFFF" opacity="0.72" />
                  </g>
                </g>
                <path
                  d={isFemale ? 'M110 99 Q126 85 142 99' : 'M111 99 Q126 87 141 99'}
                  stroke="#21140E"
                  strokeWidth={isFemale ? '3.8' : '2.8'}
                  strokeLinecap="round"
                  fill="none"
                />
                {isFemale && (
                  <path
                    d="M142 98 L146 94 M138 94 L141 89"
                    stroke="#21140E"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                )}
              </g>
            )}

            {/* Cute 3D Sculpted Nose */}
            <g>
              <ellipse cx="100" cy="123" rx="8.5" ry="6.2" fill="#CC8D73" opacity="0.34" />
              <path
                d="M94 114 Q100 124 106 114"
                fill="none"
                stroke="#C98970"
                strokeWidth="2"
                strokeLinecap="round"
                opacity="0.55"
              />
              <ellipse cx="98.5" cy="119.5" rx="4.2" ry="2.6" fill={`url(#${idPrefix}-nose)`} />
            </g>

            {/* Expressive Mouth */}
            {renderMouth()}

            {/* Front Sculpted Hair (Male tousled vs Female parted waves) */}
            {isFemale ? (
              <g>
                <path
                  d="M44 96 C41 64, 56 34, 96 31 C116 29, 134 36, 145 48 C154 58, 159 76, 156 98 C151 74, 138 59, 117 55 C106 53, 98 59, 92 67 C82 54, 62 56, 49 82 Z"
                  fill={`url(#${idPrefix}-hair)`}
                />
                <path
                  d="M64 46 C78 36, 108 34, 132 46"
                  stroke={`url(#${idPrefix}-hair-sheen)`}
                  strokeWidth="8"
                  strokeLinecap="round"
                  fill="none"
                />
              </g>
            ) : (
              <g>
                {/* Tousled modern 3D male hair crown */}
                <path
                  d="M43 97 C37 78, 42 56, 56 44 C52 33, 66 22, 82 27 C92 17, 115 18, 126 28 C142 25, 155 37, 151 51 C162 61, 163 82, 155 98 C152 79, 141 64, 124 61 C115 68, 99 66, 91 58 C78 69, 57 70, 48 86 Z"
                  fill={`url(#${idPrefix}-hair)`}
                />
                {/* Soft tousled front locks */}
                <path
                  d="M72 56 C78 44, 95 40, 108 48 C96 50, 86 58, 76 66 Z"
                  fill="#3A281F"
                />
                <path
                  d="M96 46 C110 38, 128 42, 139 56 C126 52, 112 52, 100 57 Z"
                  fill="#36241B"
                />
                {/* Glossy crown highlight */}
                <path
                  d="M66 42 C86 30, 112 31, 132 41"
                  stroke={`url(#${idPrefix}-hair-sheen)`}
                  strokeWidth="7"
                  strokeLinecap="round"
                  fill="none"
                />
              </g>
            )}
          </svg>
        </div>
      </div>
    </div>
  );
}
