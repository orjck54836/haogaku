import { ReactNode, useState } from 'react';
import { View, Image, StyleProp, ViewStyle } from 'react-native';
import { radius as R, shadows } from '../theme';

/**
 * 照片當底的色塊：照片在下、一層單色平光遮罩在上、內容在最上面。
 *
 * - 陰影在外層、裁圖在內層：overflow:'hidden' 和 iOS 陰影不能在同一層。
 * - 遮罩一律單層平光，不用多層矩形假裝漸層（實機會看到灰帶，見 CLAUDE.md）。
 * - Image 的寬高用 onLayout 量出來的數字。這裡的高度是內容撐出來的，
 *   `height: '100%'` 在模擬器上實測只蓋到一部分（右邊和下面露出遮罩色）；
 *   只下四邊 inset 又會照圖片本身尺寸放大成局部特寫。量到之前先不畫圖，只有底色。
 */
export default function PhotoBlock({ photo, tint, opacity = 0.8, radius = R.xl, shadow = true, style, children }: {
  photo: number; tint: string; opacity?: number; radius?: number; shadow?: boolean;
  style?: StyleProp<ViewStyle>; children: ReactNode;
}) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  return (
    <View style={[{ borderRadius: radius }, shadow ? shadows.md : null]}>
      <View onLayout={e => {
          const { width: w, height: h } = e.nativeEvent.layout;
          if (!size || size.w !== w || size.h !== h) setSize({ w, h });
        }}
        style={[{ borderRadius: radius, overflow: 'hidden', backgroundColor: tint }, style]}>
        {size ? <Image source={photo} resizeMode="cover"
          style={{ position: 'absolute', top: 0, left: 0, width: size.w, height: size.h }} /> : null}
        <View style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: tint, opacity }} />
        {children}
      </View>
    </View>
  );
}
