/** The part of the Web Animations API that jsdom lacks, on the test's clock. */
export class FakeAnimation {
  isRunning = true;
  private rate = 1;
  private anchorTime = 0;
  private anchoredAt = performance.now();

  constructor(
    readonly target: Element,
    readonly keyframes: Keyframe[],
    readonly timing: KeyframeAnimationOptions,
  ) {}

  get currentTime(): number {
    return this.anchorTime + (performance.now() - this.anchoredAt) * this.rate;
  }

  set currentTime(time: number) {
    this.anchorTime = time;
    this.anchoredAt = performance.now();
  }

  get playbackRate(): number {
    return this.rate;
  }

  set playbackRate(rate: number) {
    this.updatePlaybackRate(rate);
  }

  updatePlaybackRate(rate: number): void {
    this.currentTime = Number(this.currentTime);
    this.rate = rate;
  }

  cancel(): void {
    this.isRunning = false;
  }
}

export function installAnimations() {
  const animations: FakeAnimation[] = [];
  const original = Element.prototype.animate;

  Element.prototype.animate = function animate(
    this: Element,
    keyframes,
    timing,
  ) {
    const animation = new FakeAnimation(
      this,
      keyframes as Keyframe[],
      timing as KeyframeAnimationOptions,
    );

    animations.push(animation);

    return animation as unknown as Animation;
  };

  return {
    running: () => animations.filter(({ isRunning }) => isRunning),
    uninstall: () => {
      Element.prototype.animate = original;
    },
  };
}
