// Where each technique is in the textbook, and in which file of this project it is used. The
// step-by-step page shows sections and pages from here, and a test compares them with the files.

interface Technique {
  /** Name in the book. */
  name: string;
  /** Sections with the printed page numbers of the 4th edition, global edition. */
  book: readonly { section: string; page: number }[];
  /** Path below `src`. */
  file: string;
}

const inBook = (file: string, name: string, ...places: [section: string, page: number][]) => ({
  name,
  book: places.map(([section, page]) => ({ section, page })),
  file,
});

export const TECHNIQUES = {
  acquisition: inBook(
    'services/frameSource/CameraFrameSource.ts',
    'Image sensing and acquisition',
    ['2.3', 57],
  ),
  regionOfInterest: inBook('core/imageProcessing/regionOfInterest.ts', 'Region of interest', [
    '2.6',
    90,
  ]),
  shrinking: inBook(
    'services/frameSource/CameraFrameSource.ts',
    'Image interpolation (shrinking)',
    ['2.4', 77],
  ),
  rgb: inBook('core/imageProcessing/channelStatistics.ts', 'RGB color model', ['6.2', 407]),
  histogram: inBook('core/imageProcessing/channelStatistics.ts', 'Histogram', ['3.3', 133]),
  meanAndStd: inBook(
    'core/imageProcessing/meanAndStandardDeviation.ts',
    'Mean and standard deviation',
    ['3.3', 150],
  ),
  thresholding: inBook('core/imageProcessing/thresholding.ts', 'Thresholding', ['10.3', 743]),
  interpolation: inBook('core/imageProcessing/linearInterpolation.ts', 'Linear interpolation', [
    '2.4',
    77,
  ]),
  negative: inBook('core/imageProcessing/imageNegative.ts', 'Image negative', ['3.2', 122]),
  boxFilter: inBook('core/imageProcessing/boxFilter.ts', 'Box filter', ['3.5', 165]),
  unsharpMask: inBook('core/imageProcessing/unsharpMask.ts', 'Unsharp mask', ['3.6', 182]),
  padding: inBook(
    'core/imageProcessing/padding.ts',
    'Mirror and zero padding',
    ['3.5', 171],
    ['4.6', 256],
  ),
  fourier: inBook('core/imageProcessing/fastFourierTransform.ts', 'Fast Fourier transform', [
    '4.11',
    303,
  ]),
  butterworth: inBook(
    'core/imageProcessing/butterworthFilter.ts',
    'Butterworth filter',
    ['4.8', 278],
    ['4.9', 285],
  ),
  frequencyDomainFilter: inBook(
    'core/imageProcessing/frequencyDomainFilter.ts',
    'Filtering in the frequency domain',
    ['4.7', 266],
  ),
  hannWindow: inBook(
    'core/imageProcessing/hannWindow.ts',
    'Hann window',
    ['4.6', 257],
    ['5.11', 382],
  ),
  powerSpectrum: inBook('core/imageProcessing/powerSpectrum.ts', 'Power spectrum', ['4.6', 249]),
  median: inBook('core/imageProcessing/median.ts', 'Median', ['3.6', 174], ['5.3', 330]),
} satisfies Record<string, Technique>;

export type TechniqueName = keyof typeof TECHNIQUES;
