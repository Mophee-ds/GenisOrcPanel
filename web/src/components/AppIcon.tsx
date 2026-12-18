import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { cx } from '../utils';

interface Props {
  name: string;
  iconType: 'emoji' | 'url' | 'letter';
  icon: string;
  color: string;
  size?: number;
  status?: 'up' | 'down' | 'unknown';
  className?: string;
  style?: CSSProperties;
}

/** 统一的应用图标：emoji / 图片 URL / 首字母渐变图标，可带可用性状态点 */
export default function AppIcon({ name, iconType, icon, color, size, status, className, style }: Props) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [icon]);

  const dim = size ?? 40;
  let kind: 'emoji' | 'url' | 'letter' = iconType;
  let body: ReactNode;

  if (iconType === 'url' && icon && !imgFailed) {
    body = <img src={icon} alt="" draggable={false} onError={() => setImgFailed(true)} />;
  } else if (iconType === 'emoji') {
    kind = 'emoji';
    body = <span style={{ fontSize: Math.round(dim * 0.52), lineHeight: 1 }}>{icon || '📦'}</span>;
  } else {
    kind = 'letter';
    const initial = Array.from((name || '?').trim())[0] || '?';
    body = <span>{initial.toUpperCase()}</span>;
  }

  const mergedStyle: CSSProperties = {
    width: size,
    height: size,
    fontSize: Math.round(dim * 0.42),
    ...(size ? ({ '--icon-size': `${dim}px` } as CSSProperties) : null),
    ...({ '--c': color } as CSSProperties),
    ...style,
  };

  return (
    <div className={cx('app-icon', kind, className)} style={mergedStyle} aria-hidden>
      {body}
      {status ? <i className={cx('status-dot', status)} /> : null}
    </div>
  );
}
