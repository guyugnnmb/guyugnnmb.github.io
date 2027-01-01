import { useCallback, useEffect, useRef, useState } from 'react';
import {
  describeCatMood,
  isNightHour,
  resolveCatPetOutcome,
  resolveIdleMood,
  type CatMood,
} from '../easter/pantryCatLogic';
import { getEasterStateSnapshot, recordCatInteraction, useEasterState } from '../easter/easterStore';

interface PantryCatProps {
  petSignal?: number;
  onOpenStats?: () => void;
}

export function PantryCat({ petSignal = 0, onOpenStats }: PantryCatProps) {
  const easter = useEasterState();
  const [mood, setMood] = useState<CatMood>(() => resolveIdleMood());
  const [bubble, setBubble] = useState<string | null>(null);
  const [hovered, setHovered] = useState(false);

  const moodTimerRef = useRef<number | null>(null);
  const bubbleTimerRef = useRef<number | null>(null);
  const lastSignalRef = useRef(petSignal);

  const clearTimers = useCallback(() => {
    if (moodTimerRef.current !== null) {
      window.clearTimeout(moodTimerRef.current);
      moodTimerRef.current = null;
    }
    if (bubbleTimerRef.current !== null) {
      window.clearTimeout(bubbleTimerRef.current);
      bubbleTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const handlePet = useCallback(() => {
    clearTimers();
    const now = new Date();
    const nextCount = getEasterStateSnapshot().cat.petCount + 1;
    const outcome = resolveCatPetOutcome(nextCount, now);

    setMood(outcome.mood);
    setBubble(outcome.line);
    recordCatInteraction({
      mood: outcome.mood,
      isNight: outcome.isNight,
      timestamp: now.toISOString(),
    });

    moodTimerRef.current = window.setTimeout(() => {
      setMood(resolveIdleMood(new Date()));
      moodTimerRef.current = null;
    }, 2600);

    bubbleTimerRef.current = window.setTimeout(() => {
      setBubble(null);
      bubbleTimerRef.current = null;
    }, 4600);
  }, [clearTimers]);

  useEffect(() => {
    if (petSignal !== lastSignalRef.current) {
      lastSignalRef.current = petSignal;
      handlePet();
    }
  }, [petSignal, handlePet]);

  const displayMood: CatMood =
    mood === 'purring' || mood === 'stretch'
      ? mood
      : hovered
        ? isNightHour()
          ? 'night_owl'
          : 'alert'
        : resolveIdleMood();

  const renderEyes = () => {
    if (displayMood === 'dozing') {
      return (
        <>
          <path
            d="M16.2 14.2 Q17.8 15.6 19.4 14.2"
            stroke="var(--cat-contour)"
            strokeWidth="1.4"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M21.6 14.2 Q23.2 15.6 24.8 14.2"
            stroke="var(--cat-contour)"
            strokeWidth="1.4"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );
    }

    if (displayMood === 'purring' || displayMood === 'stretch') {
      return (
        <>
          <path
            d="M16.2 14.8 Q17.8 12.8 19.4 14.8"
            stroke="var(--cat-eye)"
            strokeWidth="1.5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d="M21.6 14.8 Q23.2 12.8 24.8 14.8"
            stroke="var(--cat-eye)"
            strokeWidth="1.5"
            strokeLinecap="round"
            fill="none"
          />
        </>
      );
    }

    const eyeRadius = displayMood === 'night_owl' ? 1.7 : 1.4;
    const eyeFill = displayMood === 'night_owl' ? 'var(--cat-eye-night)' : 'var(--cat-eye)';
    return (
      <>
        <circle cx="17.8" cy="14" r={eyeRadius} fill={eyeFill} />
        <circle cx="23.2" cy="14" r={eyeRadius} fill={eyeFill} />
        <line x1="17.8" y1="13" x2="17.8" y2="15" stroke="var(--cat-body)" strokeWidth="0.65" />
        <line x1="23.2" y1="13" x2="23.2" y2="15" stroke="var(--cat-body)" strokeWidth="0.65" />
      </>
    );
  };

  return (
    <div className="pantry-cat-anchor" id="section-pantry-cat">
      {bubble && (
        <div className="pantry-cat-bubble" role="status" aria-live="polite">
          <div>{bubble}</div>
          <div className="pantry-cat-bubble-meta">
            <span className="mono num">
              茶水间黑猫 · {describeCatMood(displayMood)} · 第 {easter.cat.petCount} 次
            </span>
            {onOpenStats && (
              <button type="button" className="text-link-btn" style={{ fontSize: 11 }} onClick={onOpenStats}>
                统计
              </button>
            )}
          </div>
        </div>
      )}

      <button
        type="button"
        className="pantry-cat-btn"
        onClick={handlePet}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onFocus={() => setHovered(true)}
        onBlur={() => setHovered(false)}
        aria-label={`茶水间黑猫，当前状态：${describeCatMood(displayMood)}，点击抚摸互动`}
        title="茶水间黑猫 · 点击轻抚"
      >
        <svg
          className={`pantry-cat-svg mood-${displayMood}`}
          viewBox="0 0 48 36"
          fill="none"
          aria-hidden="true"
        >
          {/* Tail */}
          <path
            className="pantry-cat-tail"
            d="M32 29.5 C38.5 29.5 42.5 25.2 41 19.6 C40.2 16.9 42.4 15.6 44 17.2"
            stroke="var(--cat-body)"
            strokeWidth="3.4"
            strokeLinecap="round"
          />
          <path
            className="pantry-cat-tail"
            d="M32 29.5 C38.5 29.5 42.5 25.2 41 19.6 C40.2 16.9 42.4 15.6 44 17.2"
            stroke="var(--cat-contour)"
            strokeWidth="0.9"
            strokeLinecap="round"
            opacity="0.7"
          />

          <g className="pantry-cat-body-group">
            {/* Seated body silhouette */}
            <path
              d="M13 32 C12.5 24 14.8 18.8 21.5 18.5 C28.5 18.2 33 22.8 33.5 32 Z"
              fill="var(--cat-body)"
              stroke="var(--cat-contour)"
              strokeWidth="1"
              strokeLinejoin="round"
            />

            {/* Ears */}
            <path
              className="pantry-cat-ear pantry-cat-ear-l"
              d="M14.2 11.4 L13.8 5.2 L18.8 8.6 Z"
              fill="var(--cat-body)"
              stroke="var(--cat-contour)"
              strokeWidth="1"
              strokeLinejoin="round"
            />
            <path
              className="pantry-cat-ear pantry-cat-ear-r"
              d="M26.8 11.4 L27.2 5.2 L22.2 8.6 Z"
              fill="var(--cat-body)"
              stroke="var(--cat-contour)"
              strokeWidth="1"
              strokeLinejoin="round"
            />
            <path d="M15.2 9.9 L15 7.1 L17.6 8.9 Z" fill="var(--cat-ear-inner)" />
            <path d="M25.8 9.9 L26 7.1 L23.4 8.9 Z" fill="var(--cat-ear-inner)" />

            {/* Head */}
            <ellipse
              cx="20.5"
              cy="14"
              rx="7.1"
              ry="5.8"
              fill="var(--cat-body)"
              stroke="var(--cat-contour)"
              strokeWidth="1"
            />

            {/* Eyes */}
            {renderEyes()}

            {/* Subtle nose dot */}
            <circle cx="20.5" cy="16.2" r="0.65" fill="var(--cat-contour)" />

            {/* Tucked paws */}
            <ellipse cx="17.2" cy="31.8" rx="2.3" ry="1.3" fill="var(--cat-body)" stroke="var(--cat-contour)" strokeWidth="0.9" />
            <ellipse cx="23.2" cy="31.8" rx="2.3" ry="1.3" fill="var(--cat-body)" stroke="var(--cat-contour)" strokeWidth="0.9" />
          </g>

          {/* Subtle geometric purr vibration arcs (no hearts or emojis) */}
          {displayMood === 'purring' && (
            <g className="pantry-cat-purr-arc" stroke="var(--cat-purr)" strokeWidth="1.2" strokeLinecap="round">
              <path d="M8.5 11.5 Q6.8 14 8.5 16.5" />
              <path d="M5.5 10 Q3.2 14 5.5 18" opacity="0.6" />
            </g>
          )}
        </svg>
      </button>
    </div>
  );
}
