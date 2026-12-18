import type { PosterPreset, PresetId, ThemeId, ThemeOption } from '../types/print';

export const MIN_CIRCLES = 6;
export const MAX_CIRCLES = 14;
export const MAX_HEADING_CHARS = 36;
export const MAX_SUBTITLE_CHARS = 72;
export const MAX_ITEM_CHARS = 40;

export const POSTER_PRESETS: PosterPreset[] = [
  {
    id: 'therapy',
    label: 'Therapy',
    description: 'Classic everyday mental health & mindfulness wall art',
    topGroup: {
      heading: 'I CANNOT CONTROL',
      subtitle: "(THINGS I SHOULDN'T FOCUS MY TIME & ENERGY ON)",
      items: [
        "Other people's mistakes",
        'What happens around me',
        "Other people's motives",
        "Other people's happiness",
        'The past',
        'If people like or dislike me',
        'How others respond or react',
        'The weather',
        'The future',
        "Other people's opinions",
        'What other people think or do',
      ],
    },
    bottomGroup: {
      heading: 'I CAN CONTROL',
      subtitle: '(THINGS I SHOULD FOCUS ON)',
      items: [
        'My attitude',
        'The choices I make',
        'My boundaries',
        'How I express myself',
        'Being adaptable to changes',
        'My words',
        'My thoughts and actions',
        'Asking for help',
        'The way I act',
        'Where I put my time and energy',
        'My beliefs and values',
        'How I respond',
        'The way I treat others',
      ],
    },
  },
  {
    id: 'classroom',
    label: 'Classroom',
    description: 'Social-emotional learning poster for kids & counselors',
    topGroup: {
      heading: 'OUTSIDE MY CONTROL',
      subtitle: '(THINGS I CAN LET GO OF)',
      items: [
        'What classmates say',
        'The weather outside',
        "Other kids' choices",
        'Noise in the hallway',
        "Yesterday's mistakes",
        'Who sits next to me',
        'Changes in schedule',
        'How others feel',
        'If others follow rules',
      ],
    },
    bottomGroup: {
      heading: 'INSIDE MY CONTROL',
      subtitle: '(THINGS I CAN CHOOSE EVERY DAY)',
      items: [
        'Trying my best',
        'Using kind words',
        'Taking deep breaths',
        'Asking for help',
        'Listening carefully',
        'Being a good friend',
        'My effort and focus',
        'Keeping hands to myself',
        'Learning from mistakes',
        'Having a positive attitude',
      ],
    },
  },
  {
    id: 'workplace',
    label: 'Workplace',
    description: 'Calm boundaries & burnout prevention for offices',
    topGroup: {
      heading: 'OUT OF MY CONTROL',
      subtitle: '(LET GO & PROTECT YOUR ENERGY)',
      items: [
        'Market shifts',
        "Other people's deadlines",
        'Traffic and commutes',
        'Company restructuring',
        "Coworkers' moods",
        'Unexpected tech glitches',
        'Past project outcomes',
        'How others give feedback',
        'Unplanned interruptions',
        "Others' priorities",
      ],
    },
    bottomGroup: {
      heading: 'IN MY CONTROL',
      subtitle: '(FOCUS YOUR TIME & ENERGY HERE)',
      items: [
        'My work boundaries',
        'How I prioritize tasks',
        'Taking mindful breaks',
        'Clear communication',
        'Preparing thoroughly',
        'Asking for clarity',
        'My response to stress',
        'Continuous learning',
        'Protecting my rest',
        'How I treat teammates',
        'Saying no respectfully',
      ],
    },
  },
];

export const PRESET_BY_ID: Record<PresetId, PosterPreset> = {
  therapy: POSTER_PRESETS[0],
  classroom: POSTER_PRESETS[1],
  workplace: POSTER_PRESETS[2],
};

export const THEME_OPTIONS: ThemeOption[] = [
  {
    id: 'ink-saver',
    name: 'Ink Saver',
    description: 'Crisp black & white outlines for everyday home printing',
    isPro: false,
    swatchClasses: ['bg-[#FFFFFF]', 'bg-[#64748B]', 'bg-[#111111]'],
  },
  {
    id: 'boho-earth',
    name: 'Boho Earth',
    description: 'Muted coastal blues & warm terracotta clay tones',
    isPro: true,
    swatchClasses: ['bg-[#6D8C92]', 'bg-[#D4AA56]', 'bg-[#B87D57]'],
  },
  {
    id: 'calm-botanical',
    name: 'Calm Botanical',
    description: 'Eucalyptus mist, olive sage & classic serif headings',
    isPro: true,
    swatchClasses: ['bg-[#9DB2A8]', 'bg-[#98AD79]', 'bg-[#DFC58C]'],
  },
  {
    id: 'soft-pastel',
    name: 'Soft Pastel',
    description: 'Serene cloud blue, lilac, soft peach & buttercream',
    isPro: true,
    swatchClasses: ['bg-[#B7CEE0]', 'bg-[#F2C6B2]', 'bg-[#F0D99E]'],
  },
];

export interface PosterThemePalette {
  pageFill: string;
  headingFill: string;
  subtitleFill: string;
  topCircleFills: string[];
  topCircleStroke: string | null;
  topCircleStrokeWidth: number;
  topCircleDash: string | null;
  topTextFill: string;
  bottomCircleFills: string[];
  bottomCircleStroke: string | null;
  bottomCircleStrokeWidth: number;
  bottomCircleDash: string | null;
  bottomTextFill: string;
  headingFont: string;
  subtitleFont: string;
  circleFont: string;
  organicStrength: number;
  watermarkFill: string;
}

export const POSTER_THEME_PALETTES: Record<ThemeId, PosterThemePalette> = {
  'ink-saver': {
    pageFill: '#FFFFFF',
    headingFill: '#111111',
    subtitleFill: '#475569',
    topCircleFills: ['#FFFFFF'],
    topCircleStroke: '#64748B',
    topCircleStrokeWidth: 1.15,
    topCircleDash: '4 3',
    topTextFill: '#334155',
    bottomCircleFills: ['#FFFFFF'],
    bottomCircleStroke: '#111111',
    bottomCircleStrokeWidth: 1.4,
    bottomCircleDash: null,
    bottomTextFill: '#111111',
    headingFont: '"Helvetica", Arial, sans-serif',
    subtitleFont: '"Helvetica", Arial, sans-serif',
    circleFont: '"Helvetica", Arial, sans-serif',
    organicStrength: 0.016,
    watermarkFill: '#94A3B8',
  },
  'boho-earth': {
    pageFill: '#FAF8F5',
    headingFill: '#1C1917',
    subtitleFill: '#292524',
    topCircleFills: [
      '#C8CBC4',
      '#6F8E94',
      '#8C9AB4',
      '#8CB7C2',
      '#C8CBC4',
      '#6F8E94',
      '#8C9AB4',
      '#8CB7C2',
      '#C8CBC4',
      '#6F8E94',
      '#8C9AB4',
    ],
    topCircleStroke: null,
    topCircleStrokeWidth: 0,
    topCircleDash: null,
    topTextFill: '#1C1917',
    bottomCircleFills: [
      '#E4BC83',
      '#D6AC57',
      '#BA7E58',
      '#CA9F8D',
      '#D2836B',
      '#D6AC57',
      '#AF7876',
      '#E4BC83',
      '#D6AC57',
      '#BA7E58',
      '#CA9F8D',
      '#D2836B',
      '#AF7876',
    ],
    bottomCircleStroke: null,
    bottomCircleStrokeWidth: 0,
    bottomCircleDash: null,
    bottomTextFill: '#1C1917',
    headingFont: '"Helvetica", Arial, sans-serif',
    subtitleFont: '"Helvetica", Arial, sans-serif',
    circleFont: '"Helvetica", Arial, sans-serif',
    organicStrength: 0.032,
    watermarkFill: '#9A8C80',
  },
  'calm-botanical': {
    pageFill: '#F7F8F4',
    headingFill: '#1E2A24',
    subtitleFill: '#3F5247',
    topCircleFills: [
      '#C9D1CD',
      '#9EB3A9',
      '#829B92',
      '#A8BCC4',
      '#C9D1CD',
      '#9EB3A9',
      '#829B92',
      '#A8BCC4',
      '#C9D1CD',
      '#9EB3A9',
      '#829B92',
    ],
    topCircleStroke: null,
    topCircleStrokeWidth: 0,
    topCircleDash: null,
    topTextFill: '#1B2721',
    bottomCircleFills: [
      '#DFC68E',
      '#B9C79E',
      '#99AE7C',
      '#CCA082',
      '#8AA380',
      '#DFC68E',
      '#C29B86',
      '#B9C79E',
      '#DFC68E',
      '#99AE7C',
      '#CCA082',
      '#8AA380',
      '#C29B86',
    ],
    bottomCircleStroke: null,
    bottomCircleStrokeWidth: 0,
    bottomCircleDash: null,
    bottomTextFill: '#1B2721',
    headingFont: '"Times", Georgia, serif',
    subtitleFont: '"Helvetica", Arial, sans-serif',
    circleFont: '"Helvetica", Arial, sans-serif',
    organicStrength: 0.028,
    watermarkFill: '#7F8F85',
  },
  'soft-pastel': {
    pageFill: '#FCFBF9',
    headingFill: '#292433',
    subtitleFill: '#514A5E',
    topCircleFills: [
      '#D2C6DE',
      '#B8CFE1',
      '#C3C8E3',
      '#BBD9D4',
      '#D2C6DE',
      '#B8CFE1',
      '#C3C8E3',
      '#BBD9D4',
      '#D2C6DE',
      '#B8CFE1',
      '#C3C8E3',
    ],
    topCircleStroke: null,
    topCircleStrokeWidth: 0,
    topCircleDash: null,
    topTextFill: '#262130',
    bottomCircleFills: [
      '#F2D99E',
      '#F2C5B1',
      '#E7BAC0',
      '#F0CEAA',
      '#EBB4AB',
      '#F2D99E',
      '#E3B6C3',
      '#F0CEAA',
      '#F2D99E',
      '#F2C5B1',
      '#E7BAC0',
      '#EBB4AB',
      '#E3B6C3',
    ],
    bottomCircleStroke: null,
    bottomCircleStrokeWidth: 0,
    bottomCircleDash: null,
    bottomTextFill: '#262130',
    headingFont: '"Helvetica", Arial, sans-serif',
    subtitleFont: '"Helvetica", Arial, sans-serif',
    circleFont: '"Helvetica", Arial, sans-serif',
    organicStrength: 0.026,
    watermarkFill: '#9B94A6',
  },
};
