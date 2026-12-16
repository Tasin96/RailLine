import { MapPin, Circle } from "lucide-react";

export interface TimelineStop {
  stationName: string;
  arrivalTime: string | null;
  haltMins: number;
  departureTime: string | null;
  elapsedLabel: string;
  isTerminal: boolean;
}

/**
 * Vertical dotted route timeline for Train Information (S04).
 */
export function RouteTimeline({
  stops,
  totalDurationLabel,
}: {
  stops: TimelineStop[];
  totalDurationLabel: string;
}) {
  return (
    <div className="space-y-4">
      <ol className="relative space-y-5 pl-7">
        {stops.map((stop, idx) => {
          const isLast = idx === stops.length - 1;
          return (
            <li key={`${stop.stationName}-${idx}`} className="relative pb-4 border-b border-dashed border-border last:border-b-0">
              {!isLast && (
                <span
                  aria-hidden="true"
                  className="absolute -left-[19px] top-6 h-[calc(100%+0.5rem)] w-px border-l border-dashed border-border-input"
                />
              )}
              <span
                aria-hidden="true"
                className="absolute -left-7 top-0.5 flex h-5 w-5 items-center justify-center rounded-pill bg-bg"
              >
                {stop.isTerminal ? (
                  <MapPin className="h-4 w-4 text-accent" />
                ) : (
                  <Circle className="h-3 w-3 text-accent" />
                )}
              </span>

              <p className="text-sm font-semibold text-accent">{stop.stationName}</p>
              <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-text-muted sm:grid-cols-4">
                <div>
                  <span className="font-medium text-text">Arrival:</span>{" "}
                  <span>{stop.arrivalTime ?? "Origin"}</span>
                </div>
                <div>
                  <span className="font-medium text-text">Halt:</span>{" "}
                  <span>{String(stop.haltMins).padStart(2, "0")} min</span>
                </div>
                <div>
                  <span className="font-medium text-text">Departure:</span>{" "}
                  <span>{stop.departureTime ?? "Terminus"}</span>
                </div>
                <div>
                  <span className="font-medium text-text">Elapsed:</span>{" "}
                  <span>{stop.elapsedLabel}</span>
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="pt-2 text-sm font-bold text-text">Total Duration: {totalDurationLabel}</p>
    </div>
  );
}
