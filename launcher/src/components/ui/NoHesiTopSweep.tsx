import React from 'react';

export interface NoHesiTopSweepProps {
  triggerKey: string | number;
  className?: string;
}

export const NoHesiTopSweep: React.FC<NoHesiTopSweepProps> = ({
  triggerKey,
  className = '',
}) => {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none relative h-[2px] w-full shrink-0 overflow-hidden bg-[#090B0E] ${className}`}
    >
      <div key={String(triggerKey)} className="nh-top-sweep" />
    </div>
  );
};
