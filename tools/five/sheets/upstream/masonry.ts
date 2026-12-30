function mountMasonry(grid: HTMLElement) {
  const watched = new WeakSet<Element>();
  let frame = 0;
  function layout() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const style = getComputedStyle(grid);
      const columns = Number(style.getPropertyValue("--gallery-columns"));
      const columnGap = parseFloat(style.columnGap);
      const rowGap = parseFloat(style.rowGap);
      const tiles = [...grid.querySelectorAll<HTMLElement>(".gallery-tile")];
      const width = (grid.clientWidth - columnGap * (columns - 1)) / columns;
      if (width <= 0) return;
      const heights = Array<number>(columns).fill(0);
      grid.dataset.masonry = "";
      const wideLead = !grid.hasAttribute("data-sheet-view") && columns >= 2 && tiles[0]?.hasAttribute("data-lead");
      for (const [index, tile] of tiles.entries()) {
        const tileWidth = wideLead && index === 0 ? width * 2 + columnGap : width;
        tile.style.width = `${tileWidth}px`;
      }
      const tileHeights = tiles.map(
        (tile) => tile.getBoundingClientRect().height,
      );
      for (const [index, tile] of tiles.entries()) {
        const column = heights.indexOf(Math.min(...heights));
        tile.style.insetInlineStart = `${column * (width + columnGap)}px`;
        tile.style.top = `${heights[column]}px`;
        heights[column] += tileHeights[index] + rowGap;
        if (wideLead && index === 0) heights[1] = heights[0];
        if (!watched.has(tile)) {
          watched.add(tile);
          sizes.observe(tile);
        }
      }
      grid.style.height = `${Math.max(...heights) - rowGap}px`;
    });
  }
  const sizes = new ResizeObserver(layout);
  sizes.observe(grid);
  layout();
  return layout;
}
