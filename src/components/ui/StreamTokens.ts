export type StreamName = 'Commerce' | 'Arts' | 'Science';

export interface StreamVisualStyle {
  dot: string;
  tileBg: string;
  tileText: string;
  ring: string;
  labelText: string;
  softBg: string;
}

export const STREAM_STYLES: Record<StreamName, StreamVisualStyle> = {
  Commerce: {
    dot: 'bg-[#D97706]',
    tileBg: 'bg-[#FFFBEB]',
    tileText: 'text-[#B45309]',
    ring: 'ring-[#FDE68A]',
    labelText: 'text-[#B45309]',
    softBg: 'bg-[#FEF3C7]/70',
  },
  Arts: {
    dot: 'bg-[#4F46E5]',
    tileBg: 'bg-[#EEF2FF]',
    tileText: 'text-[#4338CA]',
    ring: 'ring-[#C7D2FE]',
    labelText: 'text-[#4338CA]',
    softBg: 'bg-[#E0E7FF]/70',
  },
  Science: {
    dot: 'bg-[#0B6E75]',
    tileBg: 'bg-[#E6F4F5]',
    tileText: 'text-[#0B6E75]',
    ring: 'ring-[#99DCE0]',
    labelText: 'text-[#0B6E75]',
    softBg: 'bg-[#CCF0F2]/65',
  },
};

export function getStreamStyle(stream?: string | null): StreamVisualStyle {
  if (stream === 'Commerce' || stream === 'Arts' || stream === 'Science') {
    return STREAM_STYLES[stream];
  }
  return STREAM_STYLES.Science;
}

export function getDepartmentMonogram(shortName?: string | null, fullName?: string | null): string {
  const source = (shortName || fullName || 'DP')
    .replace(/B\.?Sc\.?/gi, '')
    .replace(/B\.?Com\.?/gi, '')
    .replace(/B\.?A\.?/gi, '')
    .replace(/[().]/g, ' ')
    .trim();

  const words = source.split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    const fallback = (fullName || 'DP').replace(/[^A-Za-z]/g, '');
    return fallback.slice(0, 2).toUpperCase() || 'DP';
  }
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function getParticipationTone(rate: number): {
  bar: string;
  text: string;
  stroke: string;
} {
  if (rate >= 70) {
    return { bar: 'bg-[#059669]', text: 'text-[#047857]', stroke: '#10B981' };
  }
  if (rate >= 35) {
    return { bar: 'bg-[#0B6E75]', text: 'text-[#0B6E75]', stroke: '#14B8A6' };
  }
  if (rate > 0) {
    return { bar: 'bg-[#D97706]', text: 'text-[#B45309]', stroke: '#F59E0B' };
  }
  return { bar: 'bg-[#D5D8D0]', text: 'text-[#0C1322]/45', stroke: '#475569' };
}

export function getRatingTone(score: number): {
  bar: string;
  text: string;
  bg: string;
} {
  if (score >= 4.2) {
    return { bar: 'bg-[#059669]', text: 'text-[#047857]', bg: 'bg-[#ECFDF5]' };
  }
  if (score >= 3.5) {
    return { bar: 'bg-[#0B6E75]', text: 'text-[#0B6E75]', bg: 'bg-[#E6F4F5]' };
  }
  if (score >= 2.5) {
    return { bar: 'bg-[#D97706]', text: 'text-[#B45309]', bg: 'bg-[#FFFBEB]' };
  }
  return { bar: 'bg-[#E11D48]', text: 'text-[#BE123C]', bg: 'bg-[#FFF1F2]' };
}
