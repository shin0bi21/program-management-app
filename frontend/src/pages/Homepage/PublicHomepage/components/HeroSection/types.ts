import type { HomepageImage } from '../../../common/homepageImage';

export type HeroImage = Pick<HomepageImage, 'id' | 'imageUrl' | 'mobileUrl' | 'altText' | 'caption'>;
