import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
  type SpringOptions,
} from "framer-motion";
import { type ReactNode, useRef } from "react";

import { cn } from "@/lib/utils";

export type MagnificationDockItem = {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  className?: string;
};

type MagnificationDockProps = {
  items: MagnificationDockItem[];
  className?: string;
  distance?: number;
  baseItemSize?: number;
  magnification?: number;
  spring?: SpringOptions;
};

type DockButtonProps = MagnificationDockItem & {
  mouseX: MotionValue<number>;
  distance: number;
  baseItemSize: number;
  magnification: number;
  spring: SpringOptions;
};

function DockButton({
  icon,
  label,
  onClick,
  className,
  mouseX,
  distance,
  baseItemSize,
  magnification,
  spring,
}: DockButtonProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const reduceMotion = useReducedMotion();
  const mouseDistance = useTransform(mouseX, (pointerX) => {
    const rect = ref.current?.getBoundingClientRect();
    return rect ? pointerX - (rect.left + rect.width / 2) : distance;
  });
  const targetSize = useTransform(
    mouseDistance,
    [-distance, 0, distance],
    [baseItemSize, reduceMotion ? baseItemSize : magnification, baseItemSize],
  );
  const size = useSpring(targetSize, spring);

  return (
    <motion.button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "group relative shrink-0 rounded-full border border-white/60 shadow-md",
        "inline-flex items-center justify-center focus-visible:outline-none",
        "focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        className,
      )}
      style={{ width: size, height: size }}
      whileTap={reduceMotion ? undefined : { scale: 0.94 }}
    >
      <span className="flex items-center justify-center">{icon}</span>
      <span
        role="tooltip"
        className={cn(
          "pointer-events-none absolute -top-9 left-1/2 z-20 -translate-x-1/2",
          "whitespace-nowrap rounded-md border border-border bg-card px-2 py-1",
          "text-[10px] font-semibold text-foreground opacity-0 shadow-sm transition-opacity",
          "group-hover:opacity-100 group-focus-visible:opacity-100",
        )}
      >
        {label}
      </span>
    </motion.button>
  );
}

export function MagnificationDock({
  items,
  className,
  distance = 90,
  baseItemSize = 32,
  magnification = 42,
  spring = { mass: 0.12, stiffness: 190, damping: 16 },
}: MagnificationDockProps) {
  const mouseX = useMotionValue(Number.POSITIVE_INFINITY);

  return (
    <div
      role="toolbar"
      aria-label="Social links"
      className={cn(
        "flex h-11 items-center gap-1 rounded-full border border-border/70",
        "bg-card/75 px-1.5 shadow-sm backdrop-blur-md",
        className,
      )}
      onMouseMove={(event) => mouseX.set(event.clientX)}
      onMouseLeave={() => mouseX.set(Number.POSITIVE_INFINITY)}
    >
      {items.map((item) => (
        <DockButton
          key={item.label}
          {...item}
          mouseX={mouseX}
          distance={distance}
          baseItemSize={baseItemSize}
          magnification={magnification}
          spring={spring}
        />
      ))}
    </div>
  );
}