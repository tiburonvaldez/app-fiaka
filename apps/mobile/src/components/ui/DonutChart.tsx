import Animated, { useAnimatedProps, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, G } from 'react-native-svg';

export const DONUT_COLORS = ['#1F5B3A', '#C97B3C', '#7A5218', '#7A1F1F', '#3D5A80', '#9A6B9E', '#5C6B73'];

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

type DonutSlice = { total: number; color?: string };

function DonutSegment({ fraction, offset, color, radius, size, strokeWidth, progress }: {
  fraction: number; offset: number; color: string; radius: number; size: number; strokeWidth: number; progress: SharedValue<number>;
}) {
  const circumference = 2 * Math.PI * radius;
  const animatedProps = useAnimatedProps(() => {
    const len = fraction * circumference * progress.value;
    return {
      strokeDasharray: `${len} ${circumference - len}`,
      strokeDashoffset: -offset * circumference,
    };
  });
  return (
    <AnimatedCircle
      cx={size / 2}
      cy={size / 2}
      r={radius}
      stroke={color}
      strokeWidth={strokeWidth}
      fill="none"
      strokeLinecap="butt"
      animatedProps={animatedProps}
    />
  );
}

export function DonutChart({ data, progress, trackColor, size = 132, strokeWidth = 20 }: {
  data: DonutSlice[]; progress: SharedValue<number>; trackColor: string; size?: number; strokeWidth?: number;
}) {
  const radius = (size - strokeWidth) / 2;
  const total = data.reduce((sum, d) => sum + d.total, 0) || 1;

  let cumulative = 0;
  const segments = data.slice(0, 6).map((d, i) => {
    const fraction = d.total / total;
    const seg = { fraction, offset: cumulative, color: d.color ?? DONUT_COLORS[i % DONUT_COLORS.length]! };
    cumulative += fraction;
    return seg;
  });

  return (
    <Svg width={size} height={size}>
      <G rotation={-90} origin={`${size / 2}, ${size / 2}`}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={trackColor} strokeWidth={strokeWidth} fill="none" />
        {segments.map((seg, i) => (
          <DonutSegment key={i} fraction={seg.fraction} offset={seg.offset} color={seg.color} radius={radius} size={size} strokeWidth={strokeWidth} progress={progress} />
        ))}
      </G>
    </Svg>
  );
}
