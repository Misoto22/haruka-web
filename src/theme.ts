/** The style sheet decides sizes and colours; what the sky needs of them is read here. */
const style = getComputedStyle(document.documentElement);

export const layout = {
  /** One column, for a narrow screen. */
  phone: false,
  /** The pages of the iPhone app stand there instead of the page's own. */
  app: false,
  /** A sheet of the iPhone app covers the lower half. */
  raised: false,
};

/** To be called again whenever the window changes. */
export function measure() {
  layout.phone = style.getPropertyValue('--phone').trim() === '1';
}

export const colorOf = (name: 'accent') => style.getPropertyValue(`--${name}`).trim();
