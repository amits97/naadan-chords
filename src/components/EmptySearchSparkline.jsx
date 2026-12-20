import React from "react";
import moment from "moment";
import { OverlayTrigger, Popover } from "react-bootstrap";
import { getWeeklySeries } from "../libs/empty-search-utils";

const BAR_WIDTH = 4;
const BAR_GAP = 2;
const SVG_HEIGHT = 22;
const MAX_BAR_HEIGHT = 18;
const MIN_BAR_HEIGHT = 4;
const ZERO_BAR_HEIGHT = 2;

export default function EmptySearchSparkline({ item, index, now }) {
  const series = getWeeklySeries(item.history, now, 12);
  const maxCount = Math.max(...series.map((point) => point.count), 0);

  if (maxCount === 0) {
    return <span className="empty-search-muted">—</span>;
  }

  const svgWidth = series.length * BAR_WIDTH + (series.length - 1) * BAR_GAP;
  const nonZeroEntries = series.filter((point) => point.count > 0);

  const popover = (
    <Popover id={`empty-search-history-${index}`} className="p-2">
      <div className="font-weight-bold mb-1">{item.searchQuery}</div>
      {item.firstSearchedAt && (
        <div className="small text-muted mb-1">
          First seen: {moment(item.firstSearchedAt).format("MMM D, YYYY")}
        </div>
      )}
      <ul className="empty-search-popover-list">
        {nonZeroEntries.map((point) => (
          <li key={point.weekKey}>
            <span>{moment.utc(point.weekKey).format("MMM D")}</span>
            <span className="font-weight-bold">{point.count}</span>
          </li>
        ))}
      </ul>
    </Popover>
  );

  return (
    <OverlayTrigger
      trigger="click"
      placement="bottom"
      overlay={popover}
      rootClose
    >
      <span
        className="empty-search-sparkline"
        title="Click for weekly breakdown"
      >
        <svg
          width={svgWidth}
          height={SVG_HEIGHT}
          viewBox={`0 0 ${svgWidth} ${SVG_HEIGHT}`}
          role="img"
          aria-label={`12-week trend for ${item.searchQuery}`}
        >
          {series.map((point, barIndex) => {
            const height =
              point.count > 0
                ? Math.max(
                    MIN_BAR_HEIGHT,
                    Math.round((point.count / maxCount) * MAX_BAR_HEIGHT)
                  )
                : ZERO_BAR_HEIGHT;
            return (
              <rect
                key={point.weekKey}
                x={barIndex * (BAR_WIDTH + BAR_GAP)}
                y={SVG_HEIGHT - height}
                width={BAR_WIDTH}
                height={height}
                rx={1}
                ry={1}
                className={
                  point.count > 0
                    ? "empty-search-bar-active"
                    : "empty-search-bar-zero"
                }
              />
            );
          })}
        </svg>
      </span>
    </OverlayTrigger>
  );
}
