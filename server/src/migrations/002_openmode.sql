-- 002_openmode: openMode 三态语义落地前的数据订正
-- 早期 open_mode 默认值写作 'new'，但前端一律以 iframe 浮窗打开，该值从未生效。
-- 现实现 new / self / iframe 三态，把历史 'new' 统一订正为 'iframe'，
-- 使既有应用保持原来的「无边框浮窗」行为不变；'iframe' 本身即为新的默认值。
UPDATE apps SET open_mode = 'iframe' WHERE open_mode = 'new';
