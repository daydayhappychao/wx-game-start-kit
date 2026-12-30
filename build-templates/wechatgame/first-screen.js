'use strict';

// 微信入口会在引擎启动前调用此模块。保留 Creator 3.8.8 的画布初始化，
// 让引擎接管第一帧，无需加载启动图或等待进度条刷新。
function start(alpha, antialias, useWebgl2) {
    const options = {
        alpha: alpha === 'true',
        antialias: antialias !== 'false',
        depth: true,
        stencil: true,
        premultipliedAlpha: false,
        preserveDrawingBuffer: false,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
    };
    const gl2 = useWebgl2 === 'true' && window.canvas.getContext('webgl2', options);
    window.WebGL2RenderingContext = Boolean(gl2);
    if (!gl2) window.canvas.getContext('webgl', options);
    return Promise.resolve();
}

function ready() {
    return Promise.resolve();
}

module.exports = { start, setProgress: ready, end: ready };
