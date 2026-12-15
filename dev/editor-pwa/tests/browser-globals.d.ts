// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) woodenCaliper
// scriptNamesSuite が使う、TypeScript の型の一覧(lib.dom)にまだ無いブラウザの関数。
// アプリは、使える環境かを確かめてから呼ぶ(File System Access API。Chrome 系だけにある)。
declare function showOpenFilePicker(options?: any): Promise<any[]>;
declare function showSaveFilePicker(options?: any): Promise<any>;

// アプリのファイルが window に載せる窓口(普通のスクリプトが1つずつ載せる形。HANDOVER §4.51)と、テスト・デスクトップ版の橋渡し。
// 中身の型までは書かない(any)。ここに無い名前を window から読むと、型の検査(scriptNamesSuite)が知らせる。
interface Window {
  SingleHtmlFormat: any;
  DocumentStyle: any;
  FontSubset: any;
  TexMath: any;
  CodeHighlight: any;
  TableModel: any;
  TableFormula: any;
  DocumentChart: any;
  DocumentCheck: any;
  ForeignPaste: any;
  SuggestDiff: any;
  DocumentComments: any;
  SuggestMode: any;
  DocumentMarkdown: any;
  DraftStore: any;
  PageGraph: any;
    MeshViewer: any;
  DocumentDiagram: any;
  DocumentDiagramDrawio: any;
  DiagramEditor: any;
  MonolioEmojiData: any;
  mermaid: any;
  __TAURI__: any;
  queryLocalFonts?: () => Promise<any[]>;
  __docEditorPages: any;
  __docEditorTables: any;
  __lastFocusedTableCell: any;
  __lastSelectAllMode: any;
  monolioTab: any;
  monolioTabs: any;
}
