import type { ReactElement } from 'react';
import type { TrainingType } from '../engine/types';

export interface IconProps {
  size?: number;
  strokeWidth?: number;
  className?: string;
}
export type Icon = (props: IconProps) => ReactElement;

function make(children: ReactElement): Icon {
  return function IconComponent({ size = 24, strokeWidth = 1.8, className }: IconProps) {
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        {children}
      </svg>
    );
  };
}

export const TrainIcon = make(
  <>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4l3 2M9 2.5h6" />
  </>,
);
export const SettingsIcon = make(
  <>
    <path d="M4 6h9M19 6h1M4 12h3M11 12h9M4 18h11M19 18h1" />
    <circle cx="16" cy="6" r="2.2" />
    <circle cx="9" cy="12" r="2.2" />
    <circle cx="17" cy="18" r="2.2" />
  </>,
);
export const StrengthIcon = make(<path d="M6.5 7v10M3.5 9.5v5M17.5 7v10M20.5 9.5v5M6.5 12h11" />);
export const PlyoIcon = make(<path d="M12 18V5M7 10l5-5 5 5M5 21h14" />);
export const BasketballIcon = make(
  <>
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3v18M5.8 5.6c3.2 3.4 3.2 9.4 0 12.8M18.2 5.6c-3.2 3.4-3.2 9.4 0 12.8" />
  </>,
);
export const RunIcon = make(
  <>
    <circle cx="14.5" cy="4.5" r="2" />
    <path d="M8 21l3-6 3 2v5M6 11l3-3h4l2 3 3 1M11 15l1-6" />
  </>,
);
export const CalisthenicsIcon = make(
  <>
    <circle cx="12" cy="4.5" r="2" />
    <path d="M12 7v7M4 4l5 4h6l5-4M9 21l3-7 3 7" />
  </>,
);
export const YogaIcon = make(
  <>
    <circle cx="12" cy="5" r="2" />
    <path d="M12 7.5V13M7.5 11.5L12 10l4.5 1.5M4.5 19c2.5-3.5 12.5-3.5 15 0M4.5 19l7.5-5 7.5 5" />
  </>,
);
export const FlameIcon = make(
  <path d="M12 3c1 4 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2.8 1.6-4 2.2-6 .9 1 1.8 1.8 2.8 2 .2-2-.6-4.4 0-6.5z" />,
);
export const TrophyIcon = make(
  <path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" />,
);
/** A flag: a fitness test. */
export const TestIcon = make(<path d="M6 21V4M6 4h11l-2.5 4L17 12H6" />);
/** A scale: the weekly check-in. */
export const CheckInIcon = make(<path d="M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 10a4 4 0 0 1 8 0M12 10l1.8-2" />);
export const DrillsIcon = make(<path d="M2.5 20.5h9M12.5 20.5h9M4.8 20.5l2.7-14h1l2.7 14M5.7 15.5h4.8M14.8 20.5l2.7-14h1l2.7 14M15.7 15.5h4.8" />);
export const OpenPlayIcon = make(
  <path d="M4 2.5h16v10H4zM9 5.5h6v5H9zM7 12.5h10M7.5 12.5l2 8h5l2-8M12 12.5v8M8.8 16.5h6.4" />,
);

export const CheckIcon = make(<path d="M5 12.5l4.5 4.5L19 7.5" />);
export const ChevronRightIcon = make(<path d="M9 5l7 7-7 7" />);
/** Tab bar icons: outlined; the Today square fills with teal when its tab is active (see `.tab-rect` in styles.css). */
export const TodayTabIcon = make(<rect className="tab-rect" x="4" y="4" width="16" height="16" rx="5" />);
export const PlanTabIcon = make(<path d="M6 21V4M6 4h12l-3 4.5L18 13H6" />);
export const SettingsTabIcon = make(
  <>
    <circle cx="12" cy="12" r="3.2" />
    <circle cx="12" cy="12" r="8.5" />
  </>,
);
export const TRAINING_ICON: Record<TrainingType, Icon> = {
  strength: StrengthIcon,
  jump: PlyoIcon,
  hoops: BasketballIcon,
  run: RunIcon,
  calisthenics: CalisthenicsIcon,
  yoga: YogaIcon,
};
