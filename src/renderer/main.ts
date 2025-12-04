/**
 * 渲染进程入口：绑定事件并展示从主进程获取的数据
 */
async function bootstrap(): Promise<void> {
  const btn = document.getElementById('btn') as HTMLButtonElement
  const output = document.getElementById('output') as HTMLPreElement

  btn.addEventListener('click', async () => {
    const info = await (window as any).api.getSystemInfo()
    output.textContent = JSON.stringify(info, null, 2)
  })
}

bootstrap()

