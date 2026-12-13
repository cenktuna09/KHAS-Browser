"""Wire the native worker to the trusted Leo panel in the local Windows fork."""
from brand import root
from pathlib import Path
from shutil import copyfile

ui='browser/ui/webui/ai_chat/'
chat='components/ai_chat/'
def insert(path,anchor,value,after=False):
    p=root/path
    s=p.read_text(encoding='utf8')
    if value in s:return
    assert s.count(anchor)==1,(path,anchor)
    p.write_text(s.replace(anchor,anchor+value if after else value+anchor),encoding='utf8',newline='\n')

insert(chat+'resources/page/api/ai_chat_api.ts','        | VoidMethodKeys<Mojom.AIChatUIHandlerInterface>',"        | 'khasPlayback'\n")
insert('chromium_src/chrome/browser/ui/accelerator_table.cc','constexpr AcceleratorMapping kBraveAcceleratorMap[] = {','''
#if BUILDFLAG(IS_WIN)
    {ui::VKEY_K, ui::EF_CONTROL_DOWN | ui::EF_SHIFT_DOWN, IDC_TOGGLE_AI_CHAT},
#endif''',True)
target=root/ui/'khas'
target.mkdir(exist_ok=True)
names=['engine.h','engine.cc','cadence.h','presentation.h','presentation.cc','flyhigh.h']
for name in names:
    src=Path('flyhigh-v0.21.0-windows-x86_64/include') if name=='flyhigh.h' else Path('native')
    copyfile(src/name,target/name)
insert(ui+'BUILD.gn','  public_deps = [','''  if (is_win) {
    sources += [
'''+''.join(f'      "khas/{name}",\n' for name in names)+'''    ]
  }

''')
insert(ui+'BUILD.gn','  if (!is_android) {\n    deps += [\n      "//chrome/browser/ui:chrome_pages",','''  if (is_win) {
    deps += [
      "//base",
      "//components/viz/common",
      "//skia",
      "//ui/aura",
      "//ui/compositor",
      "//ui/gfx",
    ]
  }

''')
insert(chat+'core/common/mojom/ai_chat.mojom','interface AIChatUIHandler {','''
  // Local, user-initiated only. Never accepts a URL, tab id or script.
  KhasPlayback(string action) => (string report);
''',True)
h=ui+'ai_chat_ui_page_handler.h'
cc=ui+'ai_chat_ui_page_handler.cc'
insert(h,'namespace content {','''#if BUILDFLAG(IS_WIN)
namespace khas { class Presentation; }
#endif

''')
insert(h,'  void ShowSoftKeyboard() override;', '''  void KhasPlayback(const std::string& action,
                    KhasPlaybackCallback callback) override;
''')
insert(h,'  raw_ptr<AIChatTabHelper> active_chat_tab_helper_', '''#if BUILDFLAG(IS_WIN)
  std::unique_ptr<khas::Presentation> khas_;
#endif
''')
insert(cc,'#include "base/barrier_callback.h"', '''#if BUILDFLAG(IS_WIN)
#include "brave/browser/ui/webui/ai_chat/khas/presentation.h"
#endif
''')
insert(cc,'void AIChatUIPageHandler::ShowSoftKeyboard() {','''void AIChatUIPageHandler::KhasPlayback(const std::string& action,
                                       KhasPlaybackCallback callback) {
  std::string report = "Etkin sekme desteklenmiyor";
#if BUILDFLAG(IS_WIN)
  if (action == "off") {
    khas_.reset();
    report = "Kapalı";
  } else if (active_chat_tab_helper_ && !profile_->IsOffTheRecord() &&
             owner_web_contents_->GetVisibility() == content::Visibility::VISIBLE) {
    auto* tab = &active_chat_tab_helper_->GetWebContents();
    if (tab->GetBrowserContext() == profile_ && khas::Eligible(tab)) {
      if (action == "status") {
        report = khas_ ? khas_->Status(tab) : "Kapalı";
      } else if (auto mode = khas::ParseMode(action)) {
        khas_.reset();
        khas_ = khas::Start(tab, *mode);
        report = khas_ ? khas_->Status(tab) : "Kapalı";
      } else {
        report = "Komut tanınmadı";
      }
    }
  }
#endif
  std::move(callback).Run(report);
}

''')
for anchor in ['void AIChatUIPageHandler::HandleWebContentsDestroyed() {','  // Unobserve the old tab.']:
    insert(cc,anchor,'\n#if BUILDFLAG(IS_WIN)\n  khas_.reset();\n#endif\n',True)
insert(chat+'resources/page/api/mock_interfaces.ts','    showSoftKeyboard: () => {},',"""    khasPlayback: async () => ({ report: 'Unavailable' }),
""")
tsx=chat+'resources/page/components/input_box/index.tsx'
insert(tsx,'    const aiChatContext = useAIChat()',"""
    const [khasReport, setKhasReport] = React.useState('')
    const runKhas = async (action: string) => {
      try {
        const { report } = await aiChatContext.api.uiHandler.khasPlayback(action)
        setKhasReport(report)
      } catch {
        setKhasReport('Panel bağlantısı kapandı')
      }
    }
    const localCommand = () => {
      const text = stringifyContent(props.context.inputText).trim()
      if (text === 'Bu sekmede 30 FPS anime modunu aç'
        || text === 'Bu sekmedeki oynatma performansını açıkla') {
        props.context.setInputText([])
        void runKhas(text.endsWith('aç') ? text : 'status')
        return true
      }
      return false
    }
""",True)
insert(tsx,'    const handleSubmit = () => {','\n      if (localCommand()) return',True)
insert(tsx,'          props.context.submitInputTextToAPI()',"""          if (localCommand()) {
            e.preventDefault()
            return
          }
""")
insert(tsx,'        {isContentAgentOn && !props.conversationStarted && (',"""        <details onKeyDown={(e) => e.stopPropagation()}>
          <summary style={{cursor:'pointer', fontWeight:600, padding:'6px'}}>KHAS Engine · Etkin sekme</summary>
          <div style={{display:'flex',flexWrap:'wrap',gap:'5px',margin:'8px 0'}}>
            {[
              ['off', 'Kapat'], ['double', '2×'], ['anime30', 'Anime 30 FPS'],
              ['adaptive', 'Adaptif'], ['status', 'Performans'],
            ].map(([action, title]) => (
              <button type='button' key={action}
                style={{border:0,borderRadius:'8px',background:'#11695f',color:'white',cursor:'pointer',padding:'6px 9px'}}
                onClick={() => void runKhas(action)}>{title}</button>
            ))}
          </div>
          <input aria-label='KHAS AI yerel komut' placeholder='KHAS AI · Yerel komut ↵'
            style={{width:'100%',boxSizing:'border-box',padding:'7px',borderRadius:'6px',marginBottom:'6px'}}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              const text = e.currentTarget.value.trim()
              if (text === 'Bu sekmede 30 FPS anime modunu aç') void runKhas(text)
              else if (text === 'Bu sekmedeki oynatma performansını açıkla') void runKhas('status')
              else setKhasReport('Komut tanınmadı')
              e.currentTarget.value = ''
            }} />
          <output style={{display:'block',fontSize:'13px',lineHeight:1.45}} aria-live='polite'>{khasReport}</output>
        </details>
""")
insert(tsx,'    const handleOnKeyDown = (e: React.KeyboardEvent) => {',"""
      if (e.target instanceof Element && e.target.closest('details')) return
""",True)

# Preserve the shared Mojo contract on iOS without enabling the Windows backend.
insert('ios/browser/ui/webui/ai_chat/ai_chat_ui_page_handler.h','  void ShowSoftKeyboard() override;', '''  void KhasPlayback(const std::string& action,
                    KhasPlaybackCallback callback) override;
''')
insert('ios/browser/ui/webui/ai_chat/ai_chat_ui_page_handler.mm','void AIChatUIPageHandler::ShowSoftKeyboard() {}','''void AIChatUIPageHandler::KhasPlayback(const std::string&,
                                       KhasPlaybackCallback callback) {
  std::move(callback).Run("Unavailable");
}

''')
