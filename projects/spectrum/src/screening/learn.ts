/** Regularized pairwise logistic fit. Each comparison contributes exactly
 * one example. The extra coordinate absorbs a tendency to choose A. */
export type Vector = number[];
export const dot = (x: Vector, y: Vector) => x.reduce((s, v, i) => s + v * y[i]!, 0);
export const diff = (a: Vector, b: Vector) => a.map((v, i) => v - b[i]!);
const mul = (a: Vector[], x: Vector) => a.map((v) => dot(v, x));
const logistic = (z: number) => 1 / (1 + Math.exp(-z));

export function fit(
  observations: { x: Vector; first: boolean }[],
  size: number,
  { fixedLast = false, orderScale = 1, scale = 1 } = {},
) {
  const data = (x: Vector) => [...x, orderScale];
  // The last signal supplies the population log odds as a fixed offset.
  // Its prior variance is zero, so a viewer cannot refit this coefficient.
  const fixed = fixedLast ? size - 1 : -1;
  const n = size + 1;
  const prior = Array.from({ length: n }, (_, i) => 0.7 * (fixed >= 0 && i >= fixed - 16 && i < fixed ? scale * scale : 1));
  let w = Array<number>(n).fill(0);
  if (fixed >= 0 && observations.length) w[fixed] = 1;
  let covariance: Vector[] = [];
  for (let step = 0; step < 12; step++) {
    // Inverse Hessian via rank-one updates, starting from the Gaussian prior.
    covariance = w.map((_, i) => w.map((_, j) => (i === j && i !== fixed ? prior[i]! : 0)));
    const gradient = w.map((v, i) => -v / prior[i]!);
    for (const obs of observations) {
      const x = data(obs.x);
      const p = logistic(dot(w, x));
      const u = mul(covariance, x);
      const curvature = p * (1 - p);
      const factor = curvature / (1 + curvature * dot(x, u));
      x.forEach((v, i) => {
        gradient[i] = gradient[i]! + v * (Number(obs.first) - p);
        const row = covariance[i]!;
        for (let j = 0; j < n; j++) row[j] = row[j]! - factor * u[i]! * u[j]!;
      });
    }
    const delta = mul(covariance, gradient);
    w = w.map((v, i) => v + delta[i]!);
    if (dot(delta, delta) < 1e-12) break;
  }
  const weights = w.slice(0, size);
  const variance = (x: Vector) => dot(x, mul(covariance, x));
  return {
    weights,
    bias: w[size]! * orderScale,
    covariance,
    examples: observations.length,
    // Expected change in log precision. We average both possible screen orders.
    information(x: Vector) {
      const score = (v: Vector) => {
        const p = logistic(dot(w, v));
        return Math.log1p(variance(v) * p * (1 - p));
      };
      return (score(data(x)) + score(data(x.map((a) => -a)))) / 2;
    },
    // Integrate over parameter uncertainty with the logistic-normal approximation.
    // Positional preference is a nuisance, never a property of a movie.
    predict(x: Vector) {
      return logistic(dot(x, weights) / Math.sqrt(1 + (Math.PI * variance([...x, 0])) / 8));
    },
    utility(x: Vector) {
      return dot(x, weights);
    },
  };
}
