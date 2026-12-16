# Optional, Not Implemented

> **Status:** ideas only. Nothing on this page is in the app. The techniques the app really uses are in the [README](../../README.md#method).
> **Book:** R. C. Gonzalez & R. E. Woods, *Digital Image Processing*, 4th edition, global edition (Pearson, 2018).

Two more techniques from the textbook could answer the question "Is there a finger on the camera?". They were left out because the current check with fixed thresholds works well on the iPhone it was tested on. They would show more of the book, but probably not make the heart rate more accurate.

| Technique | Section | Page | Task |
|---|---|---|---|
| Otsu's method | 10.3 | 747 | T4.12 |
| HSI color model, segmentation in HSI | 6.2, 6.7 | 411, 446 | T4.11 |

## Otsu's Method

**Idea:** calculate the threshold from the histogram of each picture, instead of choosing it by hand. Every possible threshold $k$ splits the pixels into two groups with the shares $P_1, P_2$ and the means $m_1, m_2$. The best one separates the groups most, which means that it maximizes the between-class variance, Eq. (10-60):

$$\sigma_B^2(k) = P_1 P_2 (m_1 - m_2)^2$$

**Use in the app:** apply it to the red channel of the 64×64 region. The share of pixels above the threshold says how much of the camera the finger covers. It would also give a black-and-white picture for the page *How it was calculated*, which now has no segmentation of single pixels.

**Weakness:** it always finds two groups, also if the finger covers everything and there is only one. The separability measure $\eta = \sigma_B^2 / \sigma_G^2$, Eq. (10-61), says how distinct the groups are, but needs a threshold of its own. So Otsu cannot replace the current check alone.

**Already there:** `histogram()` in `src/core/imageProcessing/channelStatistics.ts`.

## HSI Color Model

**Idea:** describe a color by hue (which color), saturation (how pure) and intensity (how bright), instead of red, green and blue. Eqs. (6-16) to (6-19); the last two are

$$S = 1 - \frac{3 \min(R, G, B)}{R + G + B}, \qquad I = \frac{R + G + B}{3}$$

**Use in the app:** convert the mean color of the region and require a red hue, a high saturation and enough intensity. This would replace the rule "red divided by green is at least 2", which gives hard-to-read values such as 215 when there is almost no green.

**Weakness:** hue is an angle and red is at 0°, so values just below 360° are red too. Hue also has no meaning for grey and very dark pictures, so intensity and saturation must be checked first.

## If They Are Built Later

1. Add one file each to `src/core/imageProcessing/`, for example `otsuThreshold.ts` and `hsiColorModel.ts`, and an entry in `techniques.ts` and the README.
2. Show them on the step-by-step page as a comparison that decides nothing.
3. Let them decide about the finger only if they are at least as reliable as the fixed thresholds on recordings from several people and phones. The recordings so far only contain average values per picture. That is enough to compare HSI, but Otsu needs the histogram, so the recorder would have to store that too.
4. If they decide, raise `ALGORITHM_VERSION` and update the Python reference.
