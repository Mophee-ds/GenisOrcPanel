import type { CSSProperties } from 'react';
import type { WallpaperRow } from '../types';
import { cx, resolveWallpaper } from '../utils';

/** 全屏壁纸层：内置渐变壁纸用 class 渲染，自定义壁纸用背景图 */
export function WallpaperLayer({ wallpaperRef, wallpapers = [], extraClass }: { wallpaperRef: string; wallpapers?: WallpaperRow[]; extraClass?: string }) {
  const wp = resolveWallpaper(wallpaperRef, wallpapers);
  if (wp.type === 'builtin') {
    return (
      <div className={cx('wallpaper', extraClass)} aria-hidden>
        <div className={cx('wp-img', `wp-${wp.id}`)} />
      </div>
    );
  }
  return (
    <div className={cx('wallpaper', extraClass)} aria-hidden>
      <div className="wp-img" style={{ backgroundImage: `url("${wp.url}")` }} />
    </div>
  );
}

/** 缩略图色块（设置、控制中心复用） */
export function WallpaperSwatch({ wallpaperRef, wallpapers = [], style }: { wallpaperRef: string; wallpapers?: WallpaperRow[]; style?: CSSProperties }) {
  const wp = resolveWallpaper(wallpaperRef, wallpapers);
  if (wp.type === 'builtin') {
    return <div className={cx('wp-swatch', `wp-${wp.id}`)} style={style} />;
  }
  return <div className="wp-swatch" style={{ backgroundImage: `url("${wp.url}")`, backgroundSize: 'cover', backgroundPosition: 'center', ...style }} />;
}
