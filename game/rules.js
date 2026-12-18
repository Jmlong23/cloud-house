const initialWidth = 196;
const minimumWidth = 52;
function land(topFloor, center, chain) {
  const gap = Math.abs(center - topFloor.center);
  if (gap >= topFloor.width) return null;
  const perfect = gap <= 15;
  const combo = perfect ? chain + 1 : 0;
  const expand = combo > 0 && combo % 3 === 0;
  const width = perfect
    ? Math.min(initialWidth, topFloor.width + (expand ? 36 : 0))
    : Math.max(minimumWidth, topFloor.width - gap);
  const middle = perfect ? topFloor.center : (center + topFloor.center) / 2;
  const edge = 216 - width / 2;
  return { center: Math.min(edge, Math.max(-edge, middle)), width, combo,
    expanded: width > topFloor.width };
}
