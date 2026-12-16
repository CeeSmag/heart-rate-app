// Draws pixels as they are, optionally only one colour channel as a grey picture (T7.18).
import { useEffect, useRef } from 'preact/hooks';
import { CHANNELS, type Channel } from '@core/imageProcessing/index';
import type { Picture, Rect } from '@core/types';

interface Props {
  label: string;
  picture: Picture;
  channel?: Channel;
  /** Outlined part of the picture. */
  region?: Rect;
}

export function PixelImage({ label, picture, channel, region }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { width, height, pixels } = picture;

  useEffect(() => {
    const shown = pixels.slice();
    if (channel) {
      for (let i = 0; i < shown.length; i += 4) {
        shown.fill(pixels[i + CHANNELS[channel]] ?? 0, i, i + 3);
      }
    }
    ref.current?.getContext('2d')?.putImageData(new ImageData(shown, width, height), 0, 0);
  }, [pixels, width, height, channel]);

  const percent = (part: number, of: number) => `${(100 * part) / of}%`;
  return (
    <div class="pixels">
      <canvas ref={ref} width={width} height={height} role="img" aria-label={label} />
      {region && (
        <span
          class="pixels-region"
          style={{
            left: percent(region.x, width),
            top: percent(region.y, height),
            width: percent(region.w, width),
            height: percent(region.h, height),
          }}
        />
      )}
    </div>
  );
}
