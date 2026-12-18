import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Globe } from 'lucide-react';
import { hostOf } from '../utils';

interface Props {
  url: string;
  title: string;
}

/** 内嵌窗口内容：加载动画 + 加载缓慢/禁止嵌入提示 + 新标签页打开 */
export default function IframeView({ url, title }: Props) {
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    setLoaded(false);
    setSlow(false);
    timerRef.current = window.setTimeout(() => setSlow(true), 7000);
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [url]);

  function onLoad() {
    setLoaded(true);
    setSlow(false);
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }

  return (
    <div className="iframe-wrap">
      <iframe src={url} title={title} onLoad={onLoad} allow="clipboard-read; clipboard-write; fullscreen" allowFullScreen referrerPolicy="no-referrer-when-downgrade" />
      <div className={`iframe-cover ${loaded ? 'hide' : ''}`}>
        <span className="spinner" style={{ width: 26, height: 26 }} />
        <div style={{ fontSize: 13.5, fontWeight: 600 }}>正在打开「{title}」…</div>
        <p>{hostOf(url)}</p>
      </div>
      {slow && !loaded ? (
        <div className="iframe-slow">
          <Globe size={14} />
          <span>页面长时间空白？该站点可能禁止被嵌入（X-Frame-Options / CSP）</span>
          <button className="btn sm primary" onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}>
            <ExternalLink size={12} /> 在新标签页打开
          </button>
        </div>
      ) : null}
      <button className="iframe-open-ext" title="在新标签页打开（脱离嵌入限制）" onClick={() => window.open(url, '_blank', 'noopener,noreferrer')}>
        <ExternalLink size={12} /> 在新标签页打开
      </button>
    </div>
  );
}
