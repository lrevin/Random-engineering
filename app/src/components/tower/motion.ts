import { useEffect, useState } from "react";
import { AccessibilityInfo, Animated, AppState, Easing } from "react-native";

export function useTowerMotion(focused: boolean) {
  const [reduced, setReduced] = useState<boolean | null>(null);
  const [active, setActive] = useState(AppState.currentState !== "background" && AppState.currentState !== "inactive");
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduced(value); }).catch(() => { if (mounted) setReduced(true); });
    const motion = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    const app = AppState.addEventListener("change", state => setActive(state === "active"));
    return () => { mounted = false; motion.remove(); app.remove(); };
  }, []);
  return { ready: reduced !== null, enabled: focused && active && reduced === false };
}

/** 숨쉬기와 반딧불은 화면을 떠나거나 동작 줄이기를 켜면 정지한다. */
export function useDrift(enabled: boolean, duration: number) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!enabled) return;
    const leg = (toValue: number) => Animated.timing(value, {
      toValue, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true, isInteraction: false,
    });
    const animation = Animated.loop(Animated.sequence([leg(1), leg(0)]));
    animation.start();
    return () => { animation.stop(); value.setValue(0); };
  }, [enabled, duration, value]);
  return value;
}

