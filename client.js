window.__ModuleLoader__.load({
  id: 'dsh-bookberth',
  factory(require) {
    // ===== [prelude] =====
    // Plugin identity, storage keys and the constants every later section
    // reads. This file is a classic script: the factory receives React and
    // nothing else, so browser modules are loaded with dynamic imports.

    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } = React

    const NS = 'bookshelf'
    const PANEL_ID = 'bookshelf'
    const API_ROOT = 'bookshelf/api'
    const ASSET_ROOT = 'bookshelf/assets'
    // Bump when a served browser asset changes so a loaded page cannot keep an
    // older module from its HTTP cache.
    const ASSET_VERSION = '35'
    const DISCUSSION_WORKSPACE_KEY = 'bookshelf.discussion.workspace.v1'
    const APPLE_BOOKS_ENABLED_KEY = 'bookshelf.appleBooks.enabled.v1'
    // Shelf arrangement is a reading preference, so it survives a page reload
    // unlike the transient search/sort/category view state.
    const TOC_STORAGE_KEY = 'bookshelf.toc.v1'
    const LAYOUT_STORAGE_KEY = 'bookshelf.layout.v1'
    const SHELF_LAYOUTS = ['grid', 'list']
    // Absent marker means the one-time usage guide has not opened yet. It is
    // written as the dialog opens, so a reload never repeats the tour; a storage
    // failure (private mode) degrades to once per session without an error.
    const GUIDE_SEEN_KEY = 'bookshelf.guide.v1'
    const BOOKS_TAB_KIND = 'bookshelf-reader'
    // Kept stable across the package rename so an open Books tab and existing
    // page-snapshot sessions keep their ids.
    const SIDEBAR_TAB_ID = '@local/dsh-bookshelf/reader'
    const SIDEBAR_PROJECTION_KEY = 'shelfPageSnapshot'
    const DISCUSSION_BRIDGE_VERSION = 5
    const MAX_IMPORT_BYTES = 256 * 1024 * 1024
    // Built-in categories the shelf can filter by. The Host derives or stores
    // one of these per book; custom tags are referenced by id as `tag:<id>`.
    const STATUS_CATEGORIES = ['unread', 'reading', 'finished']
    const STATUS_LABEL_KEYS = Object.freeze({
      unread: 'statusUnread',
      reading: 'statusReading',
      finished: 'statusFinished',
    })
    // Share of the book that counts as its last page; must match the Host's
    // FINISHED_PERCENT in tags.js.
    const FINISHED_PERCENT = 0.995

    // ===== [styles] =====
    // App CSS plus the reading typography tables and the DSH theme-token
    // resolution used to paint the reading frame. This stays inline: the
    // first paint needs it synchronously.

    const DISCUSSION_TEXT_CSS = `
.bsb-header{display:flex;align-items:center;gap:10px;flex:none;position:relative;text-align:left}
.bsb-source{flex:1;min-width:0}
.bsb-header .bsb-title,.bsb-meta{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bsb-header .bsb-title{margin:0;font:inherit;font-weight:600;font-size:15px;line-height:1.45;color:var(--dsw-alias-label-primary)}
.bsb-meta span{overflow:hidden;text-overflow:ellipsis}
.bsb-meta span+span{flex:none;white-space:pre;max-width:50%}
.bsb-meta{display:flex;margin-top:3px;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.bsb-segment,.bsb-quote{margin:0 auto;white-space:pre-wrap;overflow-wrap:anywhere;max-width:36em;user-select:text;-webkit-user-select:text;cursor:text}
.bsb-segment .bsb-gap{display:block;white-space:normal;height:.65em}
.bsb-segment mark,.bsb-quote{color:inherit;background:color-mix(in srgb,var(--dsw-alias-state-business-primary,#5288db) 17%,transparent);border-radius:3px;box-decoration-break:clone;-webkit-box-decoration-break:clone}
.bsb-quote{padding:10px 14px;margin-bottom:16px;font-size:14px;line-height:1.55}
`

    const CSS = DISCUSSION_TEXT_CSS + `
.bs-root{--bs-top-clearance:0px;--bs-popover-top:calc(var(--bs-top-clearance) + 56px);box-sizing:border-box;position:relative;display:flex;flex-direction:column;container:bookshelf / inline-size;width:100%;height:100%;min-width:0;min-height:0;overflow:hidden;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit}
/* Windows captions already sit above main; only macOS overlays its chrome. */
:root[data-platform="darwin"] .bs-root{--bs-top-clearance:var(--dsh-frame-top-clearance,0px)}
:root[data-platform] .bs-root:fullscreen{--bs-top-clearance:0px}
.bs-root *,.bs-root *::before,.bs-root *::after{box-sizing:border-box}
.bs-file-input{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
.bs-shelf{display:flex;flex-direction:column;height:100%;min-height:0}
.bs-header{flex:none;display:flex;align-items:flex-end;justify-content:space-between;gap:16px;padding:calc(var(--bs-top-clearance,0px) + 20px) 24px 16px}
.bs-heading{min-width:0}
.bs-title{margin:0;font-size:22px;line-height:1.25;font-weight:600;letter-spacing:-.01em}
.bs-subtitle{margin:4px 0 0;font-size:12.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.bs-header-actions{display:flex;align-items:center;gap:8px;flex:none}
.bs-import-menu-wrap{position:relative;display:inline-flex}
.bs-import-trigger{padding-right:9px}
.bs-import-trigger svg:last-child{opacity:.75}
.bs-import-menu-item>svg{flex:none;margin-top:2px;color:var(--dsw-alias-label-secondary)}
.bs-import-menu-info{display:flex;flex-direction:column;gap:2px;min-width:0}
.bs-import-menu-info strong{font-size:12.5px;font-weight:600;line-height:1.35}
.bs-import-menu-info span{font-size:11px;line-height:1.45;color:var(--dsw-alias-label-secondary)}
.bs-button{display:inline-flex;align-items:center;justify-content:center;gap:7px;font:inherit;font-size:13px;font-weight:500;line-height:1.4;padding:7px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);cursor:pointer;white-space:nowrap}
.bs-button:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}
.bs-button:disabled{opacity:.55;cursor:default}
.bs-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.bs-button-primary{background:var(--dsw-alias-brand-primary);border-color:transparent;color:var(--dsw-alias-label-primary-foreground)}
.bs-button-primary:hover:not(:disabled){background:var(--dsw-alias-brand-primary);filter:brightness(1.07)}
.bs-icon-button{display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;padding:0;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;flex:none}
.bs-icon-button:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.bs-icon-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.bs-icon-button:disabled{opacity:.4;cursor:default}
.bs-icon-button[aria-pressed="true"]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.bs-scroll{flex:1;min-width:0;min-height:0;overflow:auto;padding:6px 24px 56px;overscroll-behavior:contain}
.bs-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(164px,100%),196px));justify-content:start;gap:24px 20px;min-width:0;width:100%;margin:0}
.bs-card{position:relative;display:flex;flex-direction:column;gap:9px;min-width:0}
.bs-cover{position:relative;display:block;width:100%;aspect-ratio:3/4;margin:0;padding:0;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;overflow:hidden;text-align:left;color:#f6f1e7;box-shadow:0 1px 2px rgba(0,0,0,.12),0 10px 24px -16px rgba(0,0,0,.55)}
button.bs-cover{cursor:pointer;transition:transform .16s ease,box-shadow .16s ease}
button.bs-cover:hover{transform:translateY(-2px);box-shadow:0 2px 4px rgba(0,0,0,.16),0 16px 30px -16px rgba(0,0,0,.6)}
button.bs-cover:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.bs-cover-wrap{position:relative;z-index:1;display:block}
.bs-cover-frame{position:absolute;inset:0;display:flex;flex-direction:column;padding:34px 14px 13px}
.bs-cover-frame::before{content:"";position:absolute;inset:8px;border:1px solid rgba(255,255,255,.2);border-radius:4px;pointer-events:none}
.bs-cover-title{position:relative;padding-right:26px;font-family:'Iowan Old Style','Palatino Linotype','Songti SC','STSong','Noto Serif SC','Noto Serif CJK SC',serif;font-size:15.5px;line-height:1.35;font-weight:600;letter-spacing:.01em;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;text-shadow:0 1px 2px rgba(0,0,0,.28)}
.bs-cover-author{position:relative;margin-top:auto;padding-top:12px;padding-right:34px;font-size:11px;line-height:1.4;color:rgba(246,241,231,.76);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-cover-img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:1;opacity:0;background:var(--dsw-alias-bg-base);transition:opacity .18s ease}
.bs-cover-img[data-loaded="true"]{opacity:1}
.bs-cover-frame::before{z-index:2}
.bs-cover-title,.bs-cover-author{z-index:0}
.bs-shelf-tools{flex:none;display:flex;align-items:center;gap:10px;padding:9px 24px;border-bottom:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base)}
.bs-search{flex:1;min-width:0;display:flex;align-items:center;gap:7px;height:32px;padding:0 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}
.bs-search:focus-within{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent)}
.bs-search-input{flex:1;min-width:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:1.4;outline:none}
.bs-search-input::placeholder{color:var(--dsw-alias-label-secondary)}
.bs-search-clear{flex:none;display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.bs-search-clear:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.bs-search-clear:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.bs-sort{display:flex;align-items:center;gap:6px;font-size:11.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.bs-apple-button{display:inline-flex;align-items:center;gap:5px}
.bs-apple-button-label{white-space:nowrap}
.bs-apple-backdrop{position:absolute;inset:0;z-index:20;background:rgba(8,10,14,.52);backdrop-filter:blur(2px)}
.bs-apple-dialog{position:absolute;z-index:21;top:50%;left:50%;transform:translate(-50%,-50%);display:flex;flex-direction:column;width:min(760px,calc(100vw - 48px));max-height:min(82vh,760px);border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-overlay);box-shadow:0 28px 80px -28px rgba(0,0,0,.72);overflow:hidden}
.bs-apple-head{flex:none;display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:16px 18px 8px}
.bs-apple-heading{display:flex;flex-direction:column;gap:3px;min-width:0}
.bs-apple-title{margin:0;font-size:15px;line-height:1.35;font-weight:600;color:var(--dsw-alias-label-primary)}
.bs-apple-hint{margin:0;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.bs-apple-search{flex:none;display:flex;align-items:center;gap:7px;height:34px;margin:0 18px 8px;padding:0 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}
.bs-apple-search:focus-within{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent)}
.bs-apple-list{flex:1;min-height:0;overflow:auto;padding:2px 10px 8px;overscroll-behavior:contain}
.bs-apple-row{display:flex;align-items:center;gap:12px;padding:10px 8px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.bs-apple-row:last-child{border-bottom:0}
.bs-apple-format{flex:none;display:inline-flex;align-items:center;justify-content:center;width:44px;height:56px;border-radius:6px;background:linear-gradient(150deg,#4c5b72,#222a36);color:#f6f1e7;font-size:8.5px;font-weight:700;letter-spacing:.08em;box-shadow:0 1px 2px rgba(0,0,0,.2)}
.bs-apple-info{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.bs-apple-book-title{font-size:13px;line-height:1.4;font-weight:600;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-apple-meta{font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-apple-import{flex:none;min-width:62px;justify-content:center}
.bs-apple-state{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:220px;padding:28px;text-align:center;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary)}
.bs-apple-state strong{font-size:13px;color:var(--dsw-alias-label-primary)}
.bs-apple-error{color:var(--dsw-alias-state-error-primary)}
.bs-apple-permission{max-width:46em;font-size:11.5px;color:var(--dsw-alias-label-secondary)}
.bs-apple-notice{margin:0 18px 8px;padding:7px 10px;border-radius:6px;background:var(--dsw-alias-bg-layer-2);font-size:12px;line-height:1.5;color:var(--dsw-alias-label-primary);border-left:2px solid var(--dsw-alias-state-success-primary)}
.bs-apple-notice-error{border-left-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.bs-apple-foot{flex:none;display:flex;align-items:center;gap:8px;padding:10px 18px;border-top:1px solid var(--dsw-alias-border-l1)}
.bs-apple-count{flex:1;font-size:11.5px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.bs-link-choose{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;min-height:300px;padding:28px 26px;text-align:center}
.bs-link-choose-icon{display:flex;align-items:center;justify-content:center;width:54px;height:54px;border-radius:15px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary)}
.bs-link-choose strong{font-size:14px;color:var(--dsw-alias-label-primary)}
.bs-link-choose span{max-width:40em;font-size:12px;line-height:1.65;color:var(--dsw-alias-label-secondary)}
.bs-link-choose .bs-button{margin-top:6px}
.bs-link-error{margin:0;max-width:44em;font-size:11.5px;line-height:1.55;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}
.bs-link-note{margin:0;font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
.bs-link-folderbar{flex:none;display:flex;align-items:center;gap:10px;padding:0 18px 8px}
.bs-link-folder{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.bs-link-folder strong{font-size:12.5px;line-height:1.4;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-link-folder span{font-size:11px;line-height:1.4;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.bs-sort-select{font:inherit;font-size:11.5px;line-height:1.4;padding:5px 7px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);cursor:pointer}
.bs-sort-select:hover{background:var(--dsw-alias-bg-layer-2)}
.bs-sort-select:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.bs-tabs{flex:none;display:flex;align-items:center;gap:6px;padding:0 24px 8px}
.bs-tab{flex:none;max-width:210px;display:inline-flex;align-items:center;gap:6px;padding:5px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11.5px;line-height:1.4;cursor:pointer;white-space:nowrap}
.bs-tab:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.bs-tab:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.bs-tab[aria-pressed="true"]{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary)}
.bs-tab-count{font-variant-numeric:tabular-nums;opacity:.75}
.bs-status-strip{display:flex;gap:5px;min-width:0;overflow-x:auto;scrollbar-width:none;padding:3px;margin:-3px}
.bs-tab-label{overflow:hidden;text-overflow:ellipsis}
.bs-tabs .bs-tag-filter{max-width:min(210px,44%);margin-left:auto}
.bs-tag-filter svg,.bs-tab-count{flex:none}
.bs-root .bs-tag-filter-panel{width:298px;height:364px;padding:9px;gap:6px}
.bs-tag-filter-list,.bs-tag-manage-list,.bs-tag-options{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin}
.bs-tag-filter-list button{display:flex;gap:12px;align-items:center;width:100%;padding:8px 10px;border:none;border-radius:9px;background:transparent;color:inherit;font:inherit;font-size:13px;text-align:start;cursor:pointer}
.bs-tag-filter-list button:is(:hover,:focus-visible){background:var(--dsw-alias-interactive-bg-hover);outline:none}
.bs-tag-filter-list button[aria-pressed=true]{color:var(--dsw-alias-brand-primary);font-weight:600}
.bs-tag-dialog{width:min(460px,calc(100% - 28px))}
.bs-apple-dialog.bs-tag-window{--pref-pad:20px;width:min(500px,calc(100% - 20px));max-height:min(590px,calc(100% - var(--bs-top-clearance) - 28px));top:calc(50% + var(--bs-top-clearance) / 2);overflow:hidden;outline:none;font-size:13px;line-height:1.45}
.bs-tag-window[data-many=true]{height:590px}
.bs-tag-window[data-many=true] :is(.bs-tag-form,.bs-tag-manage-list,.bs-tag-options){flex:1 1 auto}
.bs-tag-window .bs-apple-heading{flex-direction:row;align-items:baseline;gap:10px}
.bs-tag-window .bs-apple-title{flex:none;margin:0}
.bs-tag-form{display:flex;flex-direction:column;min-height:0;overflow:auto}
.bs-tag-section{padding:4px var(--pref-pad) 8px}
.bs-tag-section-title{margin:0 0 5px}
.bs-tag-empty{margin:0;padding:12px var(--pref-pad);font-size:12px;color:var(--dsw-alias-label-secondary);text-align:center;grid-column:1/-1}
.bs-tag-tools{flex:none;display:flex;align-items:center;gap:8px;padding:6px var(--pref-pad) 10px}
.bs-root .bs-tag-search{border-radius:10px;height:34px;flex:1 0 auto;width:0;background:var(--dsw-alias-bg-base)}
.bs-root .bs-tag-search:focus-within{box-shadow:0 0 0 1px var(--dsw-alias-brand-primary)}
.bs-tag-window .bs-tag-search input:focus-visible{outline:none}
.bs-tag-filter-panel .bs-tag-search{width:100%;flex:none}
.bs-tag-search svg{flex:none}
.bs-tag-manage-list,.bs-tag-options{margin:0 calc(var(--pref-pad) - 6px) 8px;min-height:52px;padding:2px 3px}
.bs-tag-manage-row{display:flex;align-items:center;flex-wrap:wrap;gap:5px;min-height:45px;padding:5px 4px 5px 8px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.bs-tag-manage-row:last-child{border:none}
.bs-tag-manage-row>svg{flex:none;margin-right:6px;color:var(--dsw-alias-label-tertiary)}
.bs-tag-name{min-width:0;flex:1;overflow-wrap:anywhere;text-wrap:pretty;margin-right:4px}
.bs-tag-manage-row .bs-rename-input,.bs-tag-new .bs-rename-input{flex:1;min-width:0;width:0}
.bs-tag-manage-count{flex:none;font-size:12px;margin-right:5px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.bs-tag-confirm{flex-basis:100%;display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding-block:4px;justify-content:flex-end;font-size:12px}
.bs-tag-confirm span{flex:1 1 180px;color:var(--dsw-alias-label-secondary)}
.bs-tag-window .bs-tag-danger:is(.bs-button,:hover){color:var(--dsw-alias-state-error-primary,#c0392b)}
.bs-tag-window .bs-tag-foot{padding:12px var(--pref-pad)}
.bs-tag-foot .bs-tag-empty{padding:0;width:100%}
.bs-tag-new{flex:none;display:flex;width:100%;gap:8px}
.bs-tag-form>.bs-tag-new{padding:4px var(--pref-pad) 12px}
.bs-tag-window .bs-rename-error{padding:4px var(--pref-pad);margin:0}
.bs-tag-status{display:flex;background:var(--dsw-alias-bg-base);padding:3px;border-radius:12px}
.bs-tag-window .bs-tag-choice{display:flex;align-items:center;justify-content:center;gap:9px;border:0;border-radius:9px;padding:7px 9px;background:transparent;color:inherit;font:inherit;cursor:pointer;overflow-wrap:anywhere}
.bs-tag-window .bs-tag-choice[aria-pressed=true]{font-weight:600}
.bs-tag-choice:disabled{opacity:.48;cursor:default}
.bs-tag-window .bs-tag-status button{flex:1;padding:6px 2px;font-size:12px}
.bs-tag-window .bs-tag-choice:is(:hover:not(:disabled),:focus-visible){background:var(--dsw-alias-interactive-bg-hover)}
.bs-tag-window .bs-tag-status button[aria-pressed=true]{background:var(--dsw-alias-bg-layer-2);box-shadow:0 1px 4px #0002;font-weight:600}
.bs-tag-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px;grid-auto-rows:max-content;align-content:start}
.bs-tag-window .bs-tag-options button{text-align:start;justify-content:flex-start;min-height:36px}
.bs-tag-window :is(.bs-tag-tools,.bs-tag-options) button[aria-pressed=true]{color:var(--dsw-alias-brand-primary);background:color-mix(in srgb,currentColor 9%,transparent)}
.bs-tag-check{display:grid;place-items:center;flex:none;width:17px;height:17px;border:1px solid var(--dsw-alias-label-tertiary);border-radius:50%}
[aria-pressed=true]>.bs-tag-check{border:none;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
@container bookshelf (max-width:540px){
  .bs-apple-dialog.bs-tag-window{--pref-pad:14px}
  .bs-tag-options{grid-template-columns:minmax(0,1fr)}
  .bs-tag-manage-row{gap:3px}
  .bs-tag-manage-row>svg{margin-right:3px}
  .bs-tabs .bs-tag-filter{padding-inline:8px;gap:4px}
  .bs-tabs .bs-tab{padding-inline:8px}
  .bs-tabs:has(.bs-tag-filter) .bs-status-strip .bs-tab-count{display:none}
  .bs-tabs .bs-tag-filter .bs-tab-count{display:none}
  .bs-tabs .bs-tag-filter{max-width:32%}
  .bs-tabs .bs-tag-filter .bs-tab-label{font-size:11.5px}
}
.bs-tag-foot{justify-content:flex-end}
.bs-settings-notice{margin:0;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-state-success-primary)}
.bs-settings-testing{color:var(--dsw-alias-label-secondary)}
.bs-local-status{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px;margin:0 0 2px;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.bs-local-status-label{font-weight:600}
.bs-local-status-ready .bs-local-status-label{color:var(--dsw-alias-state-success-primary)}
.bs-local-status-unreachable .bs-local-status-label{color:var(--dsw-alias-state-error-primary)}
.bs-local-status-unconfigured .bs-local-status-label,.bs-local-status-unavailable .bs-local-status-label{color:var(--dsw-alias-label-tertiary)}
.bs-local-status-time,.bs-local-status-checking{color:var(--dsw-alias-label-tertiary)}
.bs-local-status .bs-settings-hint{flex-basis:100%;margin:0}
.bs-local-voice{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}
.bs-local-voice .bs-tts-input{flex:1;min-width:140px}
.bs-local-voice .bs-button{font-size:11.5px;padding:4px 8px}
.bs-tts-overlay{position:absolute;left:0;right:0;bottom:14px;z-index:9;display:flex;flex-direction:column;align-items:center;gap:8px;padding:0 12px;pointer-events:none}
.bs-tts-dock{display:flex;align-items:center;gap:4px;max-width:min(780px,100%);min-width:0;padding:6px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-bg-overlay) 70%,transparent);-webkit-backdrop-filter:blur(18px) saturate(165%);backdrop-filter:blur(18px) saturate(165%);box-shadow:0 20px 44px -24px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.16);pointer-events:auto}
.bs-tts-status{flex:1;min-width:0;max-width:240px;font-size:11.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-tts-panels{display:flex;flex-direction:column;gap:8px;width:min(420px,100%);pointer-events:auto}
.bs-tts-controls{display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0}
.bs-tts-voice-readout{flex:0 1 auto;min-width:0;max-width:100%;font-size:11.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-tts-caption{display:flex;flex-direction:column;gap:4px;max-width:min(680px,100%);padding:8px 10px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:color-mix(in srgb,var(--dsw-alias-bg-overlay) 88%,transparent);backdrop-filter:blur(12px) saturate(140%);box-shadow:0 16px 36px -24px rgba(0,0,0,.6);pointer-events:auto}
.bs-tts-caption-head{display:flex;align-items:center;gap:6px}
.bs-tts-caption-label{flex:1;min-width:0;font-size:10.5px;line-height:1.4;letter-spacing:.02em;text-transform:uppercase;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-tts-caption-close{flex:none;display:flex;align-items:center;justify-content:center;width:20px;height:20px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.bs-tts-caption-close:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.bs-tts-caption-text{max-height:5.4em;overflow:hidden;font-size:13.5px;line-height:1.6;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.bs-selection-menu{position:absolute;z-index:12;display:flex;flex-direction:column;min-width:178px;max-width:min(260px,calc(100% - 16px));padding:4px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-overlay);box-shadow:0 18px 42px -22px rgba(0,0,0,.55)}
.bs-selection-preview{padding:3px 9px 5px;font-size:10.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-selection-item{display:flex;align-items:center;gap:8px;width:100%;padding:7px 9px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:1.4;text-align:left;cursor:pointer;white-space:nowrap}
.bs-selection-item:hover{background:var(--dsw-alias-bg-layer-2)}
.bs-selection-item:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.bs-selection-item:disabled{opacity:.45;cursor:default;background:transparent}
.bs-selection-divider{height:1px;margin:3px 6px;background:var(--dsw-alias-border-l1)}
.bs-tts-file{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:color-mix(in srgb,var(--dsw-alias-bg-overlay) 88%,transparent);backdrop-filter:blur(12px)}
.bs-tts-file-open{justify-content:flex-start}
.bs-tts-file-time{font-size:11.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.bs-tts-file-hint{margin:0;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.bs-tts-error{color:var(--dsw-alias-state-error-primary)}
.bs-tts-speed{display:flex;align-items:center;gap:4px;font-size:11.5px;color:var(--dsw-alias-label-secondary);flex:none}
.bs-tts-select{font:inherit;font-size:11.5px;line-height:1.4;padding:3px 5px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary)}
.bs-tts-voice{font-size:11.5px;padding:4px 8px;max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:none}
.bs-tts-settings{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;padding:8px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1)}
.bs-tts-field{display:flex;flex-direction:column;gap:3px;font-size:11px;line-height:1.4;color:var(--dsw-alias-label-secondary)}
.bs-tts-input{font:inherit;font-size:12px;line-height:1.4;padding:4px 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);min-width:180px}
.bs-tts-actions{display:flex;gap:6px;margin-left:auto}
.bs-finish-body{margin:0;padding:0 18px 12px;font-size:12.5px;line-height:1.6;color:var(--dsw-alias-label-primary)}
.bs-meta{display:flex;flex-direction:column;gap:2px;min-width:0;padding:0 2px}
.bs-book-title{font-size:13px;line-height:1.4;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-book-sub{font-size:11.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-card-progress{height:2px;margin-top:2px;border-radius:999px;background:var(--dsw-alias-border-l1);overflow:hidden}
.bs-card-progress-fill{height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary);transition:width .2s ease}
.bs-delete{position:absolute;top:8px;right:8px;z-index:2;display:flex;align-items:center;justify-content:center;width:26px;height:26px;padding:0;border:0;border-radius:7px;background:rgba(12,12,14,.55);color:#f4f1ea;opacity:0;cursor:pointer;transition:opacity .14s ease,background .14s ease;backdrop-filter:blur(4px)}
.bs-card:hover .bs-delete,.bs-delete:focus-visible{opacity:1}
.bs-delete:hover{background:rgba(185,58,58,.9)}
.bs-confirm{position:absolute;inset:0;z-index:3;display:flex;flex-direction:column;justify-content:flex-end;gap:8px;padding:14px 12px;background:linear-gradient(to top,rgba(10,10,12,.94),rgba(10,10,12,.66))}
.bs-confirm-title{margin:0;font-size:12px;line-height:1.45;font-weight:600;color:#fff;overflow-wrap:anywhere}
.bs-confirm-actions{display:flex;gap:6px}
.bs-confirm-button{flex:1;font:inherit;font-size:11.5px;line-height:1.4;padding:6px 4px;border-radius:6px;border:1px solid rgba(255,255,255,.24);background:rgba(255,255,255,.08);color:#fff;cursor:pointer}
.bs-confirm-button:hover:not(:disabled){background:rgba(255,255,255,.18)}
.bs-confirm-button.danger{background:#b93a3a;border-color:transparent}
.bs-confirm-button:disabled{opacity:.6;cursor:default}
.bs-confirm-button:focus-visible{outline:2px solid #fff;outline-offset:1px}
.bs-center{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;min-height:46vh;padding:32px 24px;text-align:center}
.bs-empty-icon{display:flex;align-items:center;justify-content:center;width:64px;height:64px;border-radius:18px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary)}
.bs-empty-title{margin:0;font-size:16px;line-height:1.4;font-weight:600}
.bs-empty-text{margin:0;max-width:34em;font-size:13px;line-height:1.7;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.bs-empty-actions{display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap}
.bs-banner{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 24px 10px;padding:8px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-size:12.5px;line-height:1.5;overflow-wrap:anywhere}
.bs-banner-error{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}
.bs-banner-ok{border-color:var(--dsw-alias-state-success-primary);color:var(--dsw-alias-state-success-primary)}
.bs-banner-close{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border:0;border-radius:5px;background:transparent;color:inherit;cursor:pointer;flex:none;opacity:.75}
.bs-banner-close:hover{background:var(--dsw-alias-bg-layer-2);opacity:1}
.bs-drop{position:absolute;inset:0;z-index:5;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;margin:10px;border:2px dashed var(--dsw-alias-brand-primary);border-radius:14px;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);font-size:13px;pointer-events:none}
.bs-spinner{display:inline-block;width:18px;height:18px;border-radius:50%;border:2px solid var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-label-secondary);animation:bs-spin .7s linear infinite;flex:none}
.bs-spinner-small{width:14px;height:14px;border-width:2px}
@keyframes bs-spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion: reduce){.bs-spinner{animation-duration:2.4s}button.bs-cover{transition:none}}
.bs-reader{display:flex;flex-direction:column;height:100%;min-height:0;background:var(--dsw-alias-bg-base)}
.bs-reader-bar{flex:none;display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:8px;min-height:48px;padding:calc(var(--bs-top-clearance,0px) + 6px) 18px 6px 12px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.bs-reader-navigation{display:flex;align-items:center;gap:2px}
.bs-reader-title-wrap{display:flex;flex-direction:column;gap:1px;flex:1;min-width:0;padding:0 4px}
.bs-reader-title{font-size:14px;line-height:1.35;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-reader-sub{font-size:11.5px;line-height:1.35;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-reader-controls{display:flex;align-items:center;justify-content:flex-end;gap:4px;flex-wrap:nowrap}
/* Match visible strokes as well as hit areas. Glyphs have different internal margins. */
.bs-reader-bar .bs-icon-button svg>*{vector-effect:non-scaling-stroke;stroke-width:1.5px}
.bs-reader-bar .bs-text-button{height:30px}
.bs-discuss-glyph{display:block;width:17px;height:17px;opacity:.78}
.bs-icon-button:hover .bs-discuss-glyph{opacity:1}
.bs-control-label{font-size:11.5px;line-height:1;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums;padding:0 5px;white-space:nowrap}
.bs-percent{min-width:34px;text-align:right}
/* Reserve a fixed footer: hover/focus must never resize the EPUB viewport. */
.bs-progress{position:relative;flex:0 0 14px;height:14px;background:var(--dsw-alias-bg-base);cursor:pointer;touch-action:none;outline:none}
.bs-progress::before{content:"";position:absolute;top:5px;left:0;right:0;height:4px;background:var(--dsw-alias-border-l1);pointer-events:none}
.bs-progress:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.bs-progress-fill{position:absolute;top:5px;height:4px;background:var(--dsw-alias-brand-primary);border-radius:0 999px 999px 0;pointer-events:none}
.bs-progress-thumb{position:absolute;top:50%;width:10px;height:10px;margin:-5px 0 0 -5px;border-radius:50%;background:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px var(--dsw-alias-bg-base);pointer-events:none}
.bs-aside-tabs{flex:none;display:flex;gap:4px;padding:14px 10px 8px 14px;border-bottom:1px solid var(--dsw-alias-border-l1);margin:0;background:inherit}
.bs-aside-tab{flex:1;min-width:0;font:inherit;font-size:12px;line-height:1.4;padding:5px 6px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bs-aside-tab:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.bs-aside-tab[aria-selected="true"]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:600}
.bs-aside-tab:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.bs-bookmark-row{display:flex;align-items:center;gap:2px;margin:0 0 2px}
.bs-bookmark-main{flex:1;min-width:0;font:inherit;font-size:12px;line-height:1.5;text-align:left;padding:5px 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-bookmark-main:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.bs-bookmark-main:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.bs-bookmark-delete{flex:none;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;opacity:0}
.bs-bookmark-row:hover .bs-bookmark-delete,.bs-bookmark-delete:focus-visible{opacity:1}
.bs-bookmark-delete:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-state-error-primary)}
.bs-bookmark-delete:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.bs-bookmark-empty{padding:12px 8px;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary)}
.bs-bookmarks-panel{position:absolute;top:var(--bs-popover-top);right:16px;z-index:6;width:min(300px,calc(100vw - 40px));max-height:min(60vh,420px);overflow:auto;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-overlay);box-shadow:0 18px 48px -20px rgba(0,0,0,.55)}
.bs-bookmarks-panel-title{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 8px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-primary)}
.bs-popover-backdrop{position:absolute;inset:0;z-index:8;background:transparent}
.bs-reader-settings{position:absolute;top:var(--bs-popover-top);right:14px;z-index:9;width:min(332px,calc(100vw - 28px));max-height:calc(100% - var(--bs-popover-top) - 12px);overflow:auto;padding:10px 13px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-overlay);box-shadow:0 22px 60px -24px rgba(0,0,0,.6)}
.bs-settings-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:0 0 4px;padding:0 0 6px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.bs-settings-title{font-size:12.5px;font-weight:600;color:var(--dsw-alias-label-primary)}
.bs-setting-row{display:flex;flex-direction:column;gap:5px;padding:7px 0}
.bs-setting-label{font-size:11.5px;line-height:1.4;color:var(--dsw-alias-label-secondary)}
.bs-setting-toggle{display:flex;align-items:center;gap:8px;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-primary);cursor:pointer}
.bs-setting-toggle input{width:15px;height:15px;margin:0;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}
.bs-setting-select{box-sizing:border-box;width:100%;min-width:0;font:inherit;font-size:12px;line-height:1.4;padding:6px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);outline:none}
.bs-setting-select:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent)}
.bs-settings-hint{margin:0 0 2px;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.bs-segmented{display:flex;flex-wrap:wrap;gap:4px}
.bs-segment{font:inherit;font-size:11.5px;line-height:1.4;padding:4px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;white-space:nowrap}
.bs-segment:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.bs-segment[aria-pressed="true"]{background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary);font-weight:600}
.bs-segment:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.bs-focus-controls{position:absolute;bottom:0;left:8px;display:flex;align-items:center;gap:2px;height:32px}
@container bookshelf (max-width:420px){.bs-focus-controls button:last-child{display:none}}
.bs-reader:fullscreen{width:100vw;height:100vh;border-radius:0;background:var(--dsw-alias-bg-base)}
.bs-reader:fullscreen .bs-reader-bar{padding-top:6px}
.bs-font-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.bs-font-status{margin:4px 0;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.bs-divider{width:1px;height:16px;margin:0 5px;background:var(--dsw-alias-border-l1)}
.bs-text-button{font:inherit;font-size:11.5px;line-height:1.4;padding:5px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;white-space:nowrap}
.bs-text-button:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.bs-text-button:disabled{opacity:.45;cursor:default}
.bs-text-button[aria-pressed="true"]{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-brand-primary)}
.bs-text-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
/* ----- [styles:annotations] ----- */
.bs-annotation-menu{position:absolute;top:var(--bs-popover-top);right:14px;z-index:9;width:min(304px,calc(100vw - 28px));max-height:calc(100% - var(--bs-popover-top) - 12px);overflow:auto;display:flex;flex-direction:column;gap:8px;padding:10px 13px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-overlay);box-shadow:0 22px 60px -24px rgba(0,0,0,.6)}
.bs-annotation-tabs{display:flex;gap:4px;padding-bottom:6px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.bs-annotation-tab{flex:1;min-width:0;font:inherit;font-size:12px;line-height:1.4;padding:5px 6px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;white-space:nowrap}
.bs-annotation-tab:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.bs-annotation-tab[aria-selected="true"]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:600}
.bs-annotation-tab:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.bs-annotation-preview{display:flex;align-items:center;justify-content:center;min-height:46px;margin:2px 0 2px;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:15px;line-height:1.6;text-align:center;overflow-wrap:anywhere}
.bs-annotation-color-row{display:flex;align-items:center;gap:8px}
.bs-annotation-hue{flex:1;min-width:0;height:16px;margin:0;padding:0;appearance:none;-webkit-appearance:none;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:linear-gradient(90deg,#ff2d2d,#ffd23f,#54d34f,#3fc8d6,#3f6cd8,#b84fd8,#ff2d2d);cursor:pointer}
.bs-annotation-hue::-webkit-slider-thumb{appearance:none;-webkit-appearance:none;width:14px;height:14px;border-radius:50%;border:2px solid #fff;background:var(--dsw-alias-label-primary);box-shadow:0 1px 3px rgba(0,0,0,.45)}
.bs-annotation-hue::-moz-range-thumb{width:12px;height:12px;border-radius:50%;border:2px solid #fff;background:var(--dsw-alias-label-primary);box-shadow:0 1px 3px rgba(0,0,0,.45)}
.bs-annotation-color-input{flex:none;width:36px;height:26px;padding:0;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:transparent;cursor:pointer}
.bs-annotation-range{width:100%;margin:2px 0 0;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}
.bs-annotation-value{float:right;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}
/* ----- [styles:reading-list] ----- */
.bs-reading-tools{display:flex;align-items:center;gap:6px;margin:0 0 8px}
.bs-reading-sort{flex:none;max-width:112px;font:inherit;font-size:11.5px;line-height:1.4;padding:4px 6px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);cursor:pointer}
.bs-reading-sort:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.bs-reading-search{flex:1;min-width:0;font:inherit;font-size:11.5px;line-height:1.4;padding:4px 7px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);outline:none}
.bs-reading-search:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent)}
.bs-reading-list{display:flex;flex-direction:column;gap:1px}
.bs-reading-row{display:flex;align-items:flex-start;gap:2px}
.bs-reading-main{flex:1;min-width:0;display:flex;align-items:flex-start;gap:8px;padding:6px 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;text-align:left;cursor:pointer}
.bs-reading-main:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.bs-reading-main:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.bs-reading-icon{flex:none;display:inline-flex;margin-top:2px}
.bs-reading-text{display:flex;flex-direction:column;gap:1px;min-width:0}
.bs-reading-label{font-size:12px;line-height:1.5;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-reading-detail{font-size:10.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-reading-delete{flex:none;display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;margin-top:3px;padding:0;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;opacity:0}
.bs-reading-row:hover .bs-reading-delete,.bs-reading-delete:focus-visible{opacity:1}
.bs-reading-delete:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-state-error-primary)}
.bs-reading-delete:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.bs-reading-empty{padding:12px 8px;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary)}
.bs-discussion-backdrop{position:absolute;inset:0;z-index:30;display:flex;align-items:center;justify-content:center;padding:8px;color:var(--dsw-alias-label-primary)}
.bs-discussion-dialog{display:flex;flex-direction:column;gap:14px;width:min(540px,100%);max-height:100%;overflow:auto;padding:22px;overscroll-behavior:contain;outline:none}
.bs-discussion-dialog>*{flex:none}
.bs-discussion-dialog h2{margin:0;font-size:18px;line-height:1.4;font-weight:600}
.bs-discussion-dialog p{margin:0;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
.bs-discussion-summary{padding:14px 16px 0;border-radius:14px;display:flow-root;background:var(--dsw-alias-bg-layer-1);box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l1);min-height:0}
.bs-discussion-summary .bsb-header{padding-bottom:11px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.bs-discussion-preview{height:clamp(112px,29vh,268px);overflow:auto;overscroll-behavior:contain;padding:12px 3px 12px 0;margin-bottom:12px}
.bs-discussion-workspace,.bs-discussion-scope>button{display:flex;align-items:center;gap:12px;font:inherit;font-size:13px;line-height:1.5;color:var(--dsw-alias-label-primary)}
.bs-discussion-workspace select{flex:1;min-width:0;max-width:72%;margin-left:auto;padding:8px;color:inherit;font:inherit;text-overflow:ellipsis}
.bs-discussion-scope>button{width:100%;background:transparent;cursor:pointer;text-align:left;border:0;padding:6px 0}
.bs-discussion-scope>button span{margin-left:auto;color:var(--dsw-alias-label-secondary);text-align:right}
.bs-discussion-scope>button[aria-expanded=true] svg{transform:rotate(180deg)}
.bs-discussion-scope>div{display:flex;flex-wrap:wrap;gap:4px 20px;padding:8px 0}
.bs-discussion-scope label{font-size:13px;display:flex;gap:6px;align-items:center;cursor:pointer;min-height:24px}
.bs-discussion-scope input{margin:0;accent-color:var(--dsw-alias-brand-primary)}
.bs-pref-group>.bs-discussion-scope{border-top:1px solid var(--dsw-alias-border-l1);padding-block:5px}
.bs-discussion-dialog :is(.bs-discussion-preview,.bs-discussion-scope button):focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
@container bookshelf (width < 480px){.bs-discussion-dialog{padding:16px;gap:10px}.bs-discussion-summary{padding:12px 12px 0}}

/* Same 12px chevron the DSH settings selects use: hidden native arrow, one
   shared glyph inset 12px from the right edge. */
.bs-setting-select,.bs-tts-select,.bs-sort-select,.bs-discussion-workspace select{
  -webkit-appearance:none;appearance:none;cursor:pointer;
  padding-right:32px;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 12 12' fill='none'%3E%3Cpath d='M3 4.5L6 7.5L9 4.5' stroke='%2381858C' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
  background-position:right 12px center;
  background-repeat:no-repeat;
  background-size:12px 12px;
}
.bs-discussion-workspace select:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.bs-discussion-dialog .bs-discussion-error{color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}
.bs-discussion-actions{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px}
.bs-reader-state{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:40px;text-align:center;font-size:13px;line-height:1.7;color:var(--dsw-alias-label-secondary)}
.bs-reader-state-error{color:var(--dsw-alias-state-error-primary)}
.bs-pdf-scroll{flex:1;min-height:0;overflow:auto;padding:24px 24px 64px;background:var(--dsw-alias-bg-layer-2);overscroll-behavior:contain}
.bs-pdf-pages{display:flex;flex-direction:column;align-items:center;gap:14px;min-width:min-content}
.bs-pdf-page{position:relative;background:#fff;border-radius:2px;box-shadow:0 1px 2px rgba(0,0,0,.18),0 14px 32px -20px rgba(0,0,0,.6);overflow:hidden}
.bs-pdf-canvas{display:block;max-width:100%;height:auto;transition:opacity .18s ease}
.bs-pdf-placeholder{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:#fff;color:#8a8f98}
.bs-epub-body{position:relative;flex:1;min-height:0;display:flex;background:var(--dsw-alias-bg-base)}
.bs-epub-toc{flex:none;width:264px;min-width:0;display:flex;flex-direction:column;overflow:hidden;border-right:1px solid var(--dsw-alias-border-l1);background:inherit}
.bs-aside-scroll{flex:1;min-height:0;overflow:auto;padding:8px 10px 40px 14px;overscroll-behavior:contain}
.bs-toc-label{display:block;width:100%;margin:0 0 1px;padding:5px 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:1.5;text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-toc-label:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.bs-toc-label[aria-current="true"]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-weight:600}
.bs-toc-label:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.bs-epub-frame-wrap{display:flex;flex:1;min-width:0;min-height:0;justify-content:center;overflow:hidden}
.bs-epub-frame{display:block;width:100%;height:100%;border:0;background:transparent}
.bs-epub-probe{position:fixed;left:-100000px;top:0;width:1px;height:1px;border:0;visibility:hidden;pointer-events:none}
@container bookshelf (max-width:720px){
  .bs-header{padding-left:20px;padding-right:20px;flex-wrap:wrap;align-items:center}
  .bs-scroll{padding-left:20px;padding-right:20px}
  .bs-banner{margin-left:20px;margin-right:20px}
  .bs-epub-toc{position:absolute;left:0;top:0;bottom:0;z-index:4;width:min(82vw,290px);background:var(--dsw-alias-bg-overlay);box-shadow:18px 0 40px -28px rgba(0,0,0,.8)}
  .bs-reader-bar{padding-left:8px;padding-right:10px;gap:5px;grid-template-columns:auto minmax(0,1fr)}
  .bs-reader-title-wrap{grid-row:1;grid-column:1/-1;padding:0 2px}
  .bs-reader-navigation,.bs-reader-controls{grid-row:2;align-self:start}
  .bs-reader-controls{gap:2px;min-width:0;overflow-x:auto;justify-content:safe flex-end;scrollbar-width:thin}
  .bs-reader-controls>*{flex:none}
  .bs-reader-controls .bs-divider{margin:0 2px}
  .bs-reader-settings{right:8px;left:8px;width:auto}
  .bs-annotation-menu{right:8px;left:8px;width:auto}
  .bs-shelf-tools{padding:8px 12px;gap:6px}
  .bs-tts-overlay{padding:0 8px;bottom:10px}
  .bs-tts-dock{max-width:100%;padding:5px 6px}
  .bs-tts-status{max-width:none}
  .bs-tts-panels{width:100%}
  .bs-tts-speed span{display:none}
  .bs-tts-voice{max-width:96px}
  .bs-row-open{padding:8px 40px 8px 8px;gap:10px}
  .bs-row-thumb{width:40px;height:52px}
  .bs-row-confirming{padding:8px;gap:8px}
  .bs-tabs{padding:0 12px 6px;gap:5px}
  .bs-sort-label{display:none}
  .bs-apple-button-label{display:none}
  .bs-apple-dialog{width:calc(100vw - 20px);max-height:88vh}
  .bs-apple-head{padding:12px 12px 6px}
  .bs-apple-search{margin:0 12px 6px}
  .bs-apple-list{padding:2px 6px 6px}
  .bs-apple-row{gap:8px;padding:9px 6px}
  .bs-apple-format{width:36px;height:48px;font-size:8px}
  .bs-apple-foot{padding:8px 12px}
  .bs-link-folderbar{padding:0 12px 6px}
  .bs-link-choose{padding:20px 16px}
}
@media (hover:none){.bs-delete{opacity:1}}
.bs-more{position:absolute;right:8px;bottom:8px;z-index:3;display:flex;align-items:center;justify-content:center;width:26px;height:26px;padding:0;border:0;border-radius:7px;background:rgba(12,12,14,.55);color:#f4f1ea;opacity:0;cursor:pointer;transition:opacity .14s ease,background .14s ease;backdrop-filter:blur(4px)}
.bs-card:hover .bs-more,.bs-more:focus-visible{opacity:1}
.bs-more:hover{background:rgba(34,38,46,.88)}
.bs-more:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.bs-list{display:flex;flex-direction:column;gap:4px;width:100%;min-width:0;margin:0}
.bs-row{position:relative;display:flex;align-items:center;gap:0;min-width:0;border-bottom:1px solid var(--dsw-alias-border-l1);border-radius:8px}
.bs-row:hover{background:var(--dsw-alias-bg-layer-1)}
.bs-row-open{flex:1;min-width:0;display:flex;align-items:center;gap:12px;padding:10px 44px 10px 10px;border:0;border-radius:8px;background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}
.bs-row-open:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.bs-row-thumb{position:relative;flex:none;width:44px;height:58px;border-radius:6px;overflow:hidden;border:1px solid var(--dsw-alias-border-l1);color:#f6f1e7;box-shadow:0 1px 2px rgba(0,0,0,.12)}
.bs-row-cover{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.bs-row-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:3px}
.bs-row-title{font-size:13.5px;line-height:1.4;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-row-sub{font-size:11.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-row-progress{height:2px;margin-top:2px;border-radius:999px;background:var(--dsw-alias-border-l1);overflow:hidden}
.bs-row-progress-fill{display:block;height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary);transition:width .2s ease}
.bs-row-actions{position:absolute;top:50%;right:6px;z-index:5;display:flex;align-items:center;transform:translateY(-50%)}
.bs-row-more{display:flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);opacity:0;cursor:pointer;transition:opacity .14s ease,background .14s ease}
.bs-row:hover .bs-row-more,.bs-row-more:focus-visible{opacity:1}
.bs-row-more:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.bs-row-more:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.bs-row-confirming{flex-wrap:wrap;padding:10px;gap:12px;background:var(--dsw-alias-bg-layer-1);border-bottom-color:transparent}
.bs-row-confirming .bs-row-sub{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.bs-row-confirm-actions{display:flex;align-items:center;gap:6px;flex:none}
.bs-row-confirm-button{font:inherit;font-size:12px;line-height:1.4;padding:6px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:7px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);cursor:pointer;white-space:nowrap}
.bs-row-confirm-button:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}
.bs-row-confirm-button.danger{background:#b93a3a;border-color:transparent;color:#fff}
.bs-row-confirm-button:disabled{opacity:.6;cursor:default}
.bs-row-confirm-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.bs-layout-toggle{display:inline-flex;align-items:center;gap:2px;padding:2px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);flex:none}
.bs-layout-button{display:inline-flex;align-items:center;justify-content:center;width:28px;height:26px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer}
.bs-layout-button:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.bs-layout-button[aria-pressed="true"]{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}
.bs-layout-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.bs-rename-dialog{width:min(430px,calc(100vw - 28px));max-height:calc(100vh - 40px)}
.bs-rename-form{display:flex;flex-direction:column;min-height:0}
.bs-rename-body{display:flex;flex-direction:column;gap:12px;padding:10px 18px 14px}
.bs-rename-field{display:flex;flex-direction:column;gap:5px}
.bs-rename-label{font-size:11.5px;line-height:1.4;color:var(--dsw-alias-label-secondary)}
.bs-rename-input{font:inherit;font-size:13px;line-height:1.4;padding:7px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:6px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);outline:none}
.bs-rename-input:focus{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary) 14%,transparent)}
.bs-rename-error{margin:0;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}
.bs-rename-foot{justify-content:flex-end}
.bs-apple-sub{margin:2px 0 0;font-size:11.5px;line-height:1.4;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.bs-apple-dialog.bs-settings-dialog.bs-audiobook-dialog{top:50%;transform:translate(-50%,-50%);max-height:calc(100% - 36px)}
.bs-audiobook-body{grid-auto-rows:max-content}
.bs-audiobook-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:24px}
.bs-audiobook-item{display:flex;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:10px 0;flex-wrap:wrap}
.bs-audiobook-item:nth-child(n+3){border-top:1px solid var(--dsw-alias-border-l1)}
.bs-audiobook-label{font-size:12px;color:var(--dsw-alias-label-secondary)}
.bs-audiobook-value{font-weight:500;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.bs-audiobook-value+span{width:100%;text-align:right}
.bs-audiobook-hint{display:flex;align-items:center;gap:6px;margin:0}
.bs-audiobook-link{display:flex;align-items:center;gap:4px;margin-right:auto;padding:6px 0;border:0;background:none;font:inherit;color:var(--dsw-alias-brand-primary);cursor:pointer}
.bs-audiobook-link:hover{text-decoration:underline}
@container (max-width:500px){
  .bs-audiobook-grid{grid-template-columns:minmax(0,1fr)}
  .bs-audiobook-item+.bs-audiobook-item{border-top:1px solid var(--dsw-alias-border-l1)}
}
.bs-audiobook-progress{height:6px;border-radius:999px;background:var(--dsw-alias-border-l1);overflow:hidden}
.bs-audiobook-progress-fill{height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary);transition:width .2s ease}
.bs-audiobook-done{display:flex;align-items:center;flex-wrap:wrap;gap:10px}
.bs-audiobook-done .bs-button{text-decoration:none}
/* First-run guide: one scrollable text column inside the shared dialog
   skeleton. Widths are relative to the panel, never to the viewport, so the
   dialog stays inside a 390px-wide bookshelf. It has no entrance animation, so
   prefers-reduced-motion needs no override. */
.bs-guide-dialog{width:min(560px,calc(100% - 28px));max-height:min(80vh,620px,calc(100% - 24px))}
.bs-guide-body{flex:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:14px;padding:4px 18px 16px;overscroll-behavior:contain}
.bs-guide-section{display:flex;flex-direction:column;gap:3px;min-width:0}
.bs-guide-heading{margin:0;font-size:12.5px;line-height:1.45;font-weight:600;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}
.bs-guide-text{margin:0;font-size:12.5px;line-height:1.65;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.bs-guide-shortcut{display:flex;align-items:center;gap:6px;margin:1px 0 0;font-size:11.5px;line-height:1.5;color:var(--dsw-alias-label-tertiary)}
.bs-guide-shortcut kbd{display:inline-flex;align-items:center;justify-content:center;min-width:24px;padding:1px 6px;border:1px solid var(--dsw-alias-border-l1);border-bottom-width:2px;border-radius:5px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:1.6;white-space:nowrap}
@container bookshelf (max-width:720px){
  .bs-guide-dialog{width:calc(100% - 20px)}
  .bs-guide-body{padding:4px 12px 14px;gap:12px}
}
@media (hover:none){.bs-more{opacity:1}}
@media (hover:none){.bs-row-more{opacity:1}}

/* ----- [styles:dsh-native] ----- */
/* Dialogs follow the DSH modal primitive (bg-layer-2 panel, panel radius,
   prominent elevation, mask tokens); menus and reader popovers follow the DSH
   menu material (specific-menu fill, 40px blur, 16px radius). */
.bs-apple-backdrop,.bs-discussion-backdrop{background:var(--dsw-alias-bg-mask-1);backdrop-filter:var(--dsw-mask-blur)}
.bs-apple-dialog,.bs-discussion-dialog{
  border:0;
  border-radius:var(--dsw-radius-panel);
  background:var(--dsw-alias-bg-layer-2);
  box-shadow:var(--dsw-elevation-prominent);
}
.bs-reader-settings,.bs-annotation-menu,.bs-bookmarks-panel,.bs-tts-settings{
  border:0;
  border-radius:var(--dsw-radius-lg);
  --dsw-elevation-stroke-color:var(--dsw-alias-border-l1);
  background:var(--dsw-specific-menu);
  -webkit-backdrop-filter:var(--dsw-menu-backdrop-filter);
  backdrop-filter:var(--dsw-menu-backdrop-filter);
  box-shadow:var(--dsw-elevation-prominent);
}
.bs-selection-menu{
  border:0;
  border-radius:var(--dsw-radius-md);
  --dsw-elevation-stroke-color:var(--dsw-alias-border-l1);
  background:var(--dsw-specific-menu);
  -webkit-backdrop-filter:var(--dsw-menu-backdrop-filter);
  backdrop-filter:var(--dsw-menu-backdrop-filter);
  box-shadow:var(--dsw-elevation-prominent);
}
.bs-settings-hint,.bs-apple-hint,.bs-audiobook-hint,.bs-tag-section-title{color:var(--dsw-alias-label-tertiary)}
.bs-setting-label,.bs-tts-field{color:var(--dsw-alias-label-secondary)}
.bs-settings-body .bs-setting-select,.bs-settings-body .bs-setting-input,
.bs-tts-settings .bs-tts-select,.bs-tts-settings .bs-tts-input,
.bs-reader-settings select,.bs-reader-settings input,
.bs-discussion-workspace select,.bs-audiobook-body select,.bs-rename-input,.bs-tts-input{
  border:0.5px solid var(--dsw-alias-border-l4);
  border-radius:var(--dsw-radius-md);
  background:var(--dsw-alias-bg-layer-1);
  color:var(--dsw-alias-label-primary);
}
.bs-settings-body .bs-setting-select:focus,.bs-settings-body .bs-setting-input:focus,
.bs-tts-settings .bs-tts-select:focus,.bs-tts-settings .bs-tts-input:focus,
.bs-reader-settings select:focus,.bs-reader-settings input:focus,
.bs-discussion-workspace select:focus,.bs-audiobook-body select:focus,
.bs-rename-input:focus,.bs-tts-input:focus{
  outline:none;
  border-color:var(--dsw-alias-state-business-primary);
  box-shadow:none;
}
.bs-button{border:0;border-radius:var(--dsw-radius-md);background:transparent;box-shadow:inset 0 0 0 var(--dsh-hairline-width,.5px) var(--dsw-alias-border-l3)}
.bs-button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.bs-button-primary{background:var(--dsw-alias-button-primary-fill);box-shadow:none;color:var(--dsw-alias-label-primary-foreground)}
.bs-button-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover);filter:none}

/* Only override tokens inside a pinned shelf or reader. Host menus and other
   panels retain the live DSH theme, including when two readers are mounted. */
.bs-root[data-bs-theme]:not([data-bs-theme="auto"]){
  --dsw-alias-bg-layer-1:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--dsw-alias-bg-base));
  --dsw-alias-bg-module-platform:var(--dsw-alias-bg-layer-1);
  --dsw-alias-bg-overlay:var(--dsw-alias-bg-layer-2);
  --dsw-specific-menu:var(--dsw-alias-bg-layer-2);
  --dsw-alias-bg-mask-1:rgba(12,14,18,.34);
  --dsw-alias-label-tertiary:var(--dsw-alias-label-secondary);
  --dsw-alias-label-primary-foreground:var(--dsw-alias-bg-base);
  --dsw-alias-border-l2:var(--dsw-alias-border-l1);
  --dsw-alias-border-l3:color-mix(in srgb,var(--dsw-alias-label-primary) 22%,transparent);
  --dsw-alias-border-l4:var(--dsw-alias-border-l3);
  --dsw-alias-interactive-bg-hover:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);
  --dsw-specific-sidebar-nav-item-active:color-mix(in srgb,var(--dsw-alias-label-primary) 11%,transparent);
  --dsw-alias-button-primary-fill:var(--dsw-alias-brand-primary);
  --dsw-alias-button-primary-hover:color-mix(in srgb,var(--dsw-alias-brand-primary) 80%,var(--dsw-alias-label-primary));
  --dsw-alias-state-business-primary:var(--dsw-alias-brand-primary);
  --dsw-elevation-prominent:0 0 0 1px var(--dsw-alias-border-l1),0 18px 56px -14px rgba(0,0,0,.36);
  accent-color:var(--dsw-alias-brand-primary);
}
.bs-theme-section{flex:none;min-width:0;padding:5px 2px 9px;container-type:inline-size}
.bs-theme-section+.bs-theme-section{padding-top:16px;border-top:1px solid var(--dsw-alias-border-l1)}
.bs-theme-heading{font:inherit;font-size:13px;line-height:1.45;font-weight:600;margin:0 0 11px}
.bs-theme-options{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:12px}
.bs-theme-choice{position:relative;display:flex;flex-direction:column;align-items:center;gap:8px;min-width:0;border:0;padding:0;background:none;cursor:pointer;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:1.35}
.bs-theme-preview{display:flex;align-items:center;justify-content:center;position:relative;width:100%;height:72px;border-radius:11px;box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 15%,transparent);transition:box-shadow .15s ease}
.bs-theme-choice:hover .bs-theme-preview{box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 42%,transparent)}
.bs-theme-choice[aria-pressed="true"]{color:var(--dsw-alias-label-primary);font-weight:600}
.bs-theme-choice[aria-pressed="true"] .bs-theme-preview{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.bs-theme-choice:focus-visible{outline:2px solid var(--dsw-alias-label-primary);outline-offset:5px;border-radius:10px}
.bs-theme-check{display:grid;place-items:center;position:absolute;right:5px;top:5px;width:15px;height:15px;border-radius:50%;background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary-foreground)}
.bs-theme-sample{font:normal 28px/1 'Iowan Old Style',Georgia,'Songti SC',serif;letter-spacing:-.04em}
.bs-theme-excerpt{margin:14px 0 0;padding:15px 20px;border-radius:11px;box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 12%,transparent);text-wrap:pretty}
.bs-theme-choice[data-choice="auto"] .bs-theme-preview::before{content:"";position:absolute;top:7px;left:7px;width:11px;height:11px;border:1px solid currentColor;border-radius:50%;background:linear-gradient(90deg,currentColor 50%,transparent 50%);opacity:.65}
.bs-theme-note{margin:10px 0 0;font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary)}
.bs-reader-settings .bs-theme-section{padding:8px 5px 14px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.bs-reader-settings .bs-theme-section:last-child{border:0;padding-bottom:4px}
.bs-reader-settings .bs-theme-heading{font-size:12px}
@container (max-width:560px){
  .bs-theme-options{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
  .bs-theme-preview{height:56px}
  .bs-theme-sample{font-size:24px}
  .bs-theme-choice{font-size:11.5px}
}
.bs-pdf-scroll[data-tint] .bs-pdf-page,.bs-pdf-scroll[data-tint] .bs-pdf-placeholder{isolation:isolate;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary)}
.bs-pdf-scroll[data-tint="light"] .bs-pdf-canvas{mix-blend-mode:multiply}
.bs-pdf-scroll[data-tint="dark"] .bs-pdf-canvas{mix-blend-mode:screen;filter:invert(1) hue-rotate(180deg) brightness(.86)}
/* EPUB quick controls. Keep the preview at the same height while dragging
   so that the track never moves under the pointer. */
.bs-reader-settings.bs-type-panel{width:min(368px,calc(100% - 28px));padding:0;display:flex;flex-direction:column;overflow:hidden;background:var(--dsw-alias-bg-overlay,var(--dsw-alias-bg-base));border-radius:18px}
.bs-type-panel .bs-settings-head{flex:none;margin:0;padding:10px 12px 6px 17px;border:none}
.bs-type-panel .bs-settings-title{font-size:14px;flex:1}
.bs-type-reset{background:none;border:0;padding:6px;color:var(--dsw-alias-brand-primary);font:inherit;font-size:12px;cursor:pointer}
.bs-type-reset:disabled{color:var(--dsw-alias-label-tertiary);opacity:.62;cursor:default}
.bs-type-controls{overflow:auto;overscroll-behavior:contain;padding:0 16px 14px;scrollbar-width:thin;min-height:0}
.bs-type-specimen{flex:none;display:flex;align-items:center;margin:2px 14px 6px;height:94px;overflow:hidden;border-radius:12px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l1)}
.bs-type-specimen p{margin:0;overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;overflow-wrap:anywhere;text-align:start}
.bs-type-picker{border-bottom:1px solid var(--dsw-alias-border-l1)}
.bs-type-picker summary{display:flex;align-items:center;min-height:43px;gap:10px;font-size:13px;cursor:pointer;list-style:none}
.bs-type-picker summary::-webkit-details-marker{display:none}
.bs-type-picker summary span{flex:1;text-align:right;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:14px}
.bs-type-picker summary svg{flex:none;color:var(--dsw-alias-label-secondary)}
.bs-type-picker[open] summary svg{transform:rotate(90deg)}
.bs-font-search{display:flex;align-items:center;gap:6px;padding:0 9px;background:var(--dsw-alias-bg-layer-1);border-radius:9px;box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary)}
.bs-font-search:focus-within{box-shadow:inset 0 0 0 1.5px var(--dsw-alias-brand-primary)}
.bs-type-panel .bs-font-search input{flex:1;min-width:0;border:0;padding:8px 0;outline:none;background:transparent;font:inherit;font-size:13px}
.bs-font-list{max-height:clamp(118px,25vh,230px);overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;margin:7px 0}
.bs-font-choice{display:flex;align-items:center;gap:9px;width:100%;min-height:38px;cursor:pointer;background:none;border:0;border-radius:8px;padding:5px 9px;color:inherit;font:inherit;font-size:13px;text-align:left}
.bs-font-choice:hover{background:var(--dsw-alias-interactive-bg-hover)}
.bs-font-choice[aria-pressed="true"]{background:var(--dsw-specific-sidebar-nav-item-active)}
.bs-font-choice span:first-child{flex:none;font-size:17px;width:57px;white-space:nowrap}
.bs-font-choice span:nth-child(2){flex:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bs-font-choice svg{flex:none;color:var(--dsw-alias-brand-primary)}
.bs-type-panel .bs-font-actions{justify-content:center}
.bs-type-panel .bs-type-styles{display:grid;grid-template-columns:1fr 1fr;gap:12px;padding-bottom:4px}
.bs-type-styles label{min-width:0}
.bs-type-scale{padding-top:10px}
.bs-type-caption{display:flex;align-items:baseline;justify-content:space-between;font-size:13px;line-height:1.4;gap:8px}
.bs-type-caption span{font-size:12px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}
.bs-type-track{display:flex;align-items:center;gap:10px;margin:3px -2px 0}
.bs-type-step{display:grid;place-items:center;flex:none;width:32px;height:32px;padding:0;border:2px solid transparent;border-radius:50%;background:color-mix(in srgb,currentColor 9%,transparent) padding-box;color:var(--dsw-alias-label-primary);cursor:pointer;touch-action:manipulation}
.bs-type-step:disabled{opacity:.35;cursor:default}
.bs-type-step:hover:not(:disabled){background-color:color-mix(in srgb,currentColor 15%,transparent)}
.bs-type-step:active:not(:disabled){background-color:color-mix(in srgb,currentColor 23%,transparent);transform:scale(.92)}
.bs-type-panel .bs-type-track input[type="range"]{appearance:none;padding:0;flex:1;min-width:0;margin:0;height:28px;background:transparent;border:0;box-shadow:none;cursor:pointer;touch-action:pan-y}
.bs-type-track input::-webkit-slider-runnable-track{height:5px;border-radius:5px;background:linear-gradient(to right,var(--dsw-alias-brand-primary) var(--bs-fill),color-mix(in srgb,currentColor 14%,transparent) var(--bs-fill))}
.bs-type-track input::-webkit-slider-thumb{appearance:none;width:18px;height:18px;border-radius:50%;margin-top:-6.5px;background:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.1),0 1px 5px rgba(0,0,0,.23)}
.bs-type-track input::-moz-range-track{height:5px;border-radius:5px;background:color-mix(in srgb,currentColor 14%,transparent)}
.bs-type-track input::-moz-range-progress{height:5px;background:var(--dsw-alias-brand-primary);border-radius:5px}
.bs-type-track input::-moz-range-thumb{width:18px;height:18px;background:white;border:1px solid rgba(0,0,0,.15);border-radius:50%}
.bs-type-panel :is(.bs-type-reset,.bs-type-step,summary,.bs-font-choice,.bs-type-track input):focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.bs-type-controls>.bs-setting-row{flex-direction:row;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:10px 0 12px}
.bs-type-controls>.bs-setting-row>.bs-setting-label{font-size:13px;color:inherit}
.bs-type-panel .bs-segmented{gap:0;padding:3px;border-radius:9px;background:var(--dsw-alias-interactive-bg-hover)}
.bs-type-panel .bs-segment{border:0;padding:5px 10px}
.bs-type-panel .bs-segment[aria-pressed="true"]{background:var(--dsw-alias-bg-base);box-shadow:0 1px 3px rgba(0,0,0,.12)}
.bs-type-panel .bs-theme-section{border-top:1px solid var(--dsw-alias-border-l1);padding:10px 3px 5px}
.bs-type-panel .bs-theme-options{grid-template-columns:repeat(6,minmax(0,1fr));gap:10px;margin-top:10px}
.bs-type-panel .bs-theme-preview{height:38px;border-radius:9px}
.bs-type-panel .bs-theme-sample{font-size:18px}
.bs-type-panel .bs-theme-choice[data-choice="auto"] .bs-theme-preview::before{width:7px;height:7px;left:3px;top:3px}
@media(max-height:540px){.bs-type-specimen{display:none}}
/* The tab strip stays in place when switching between short and long forms. */
.bs-apple-dialog.bs-settings-dialog{
  --pref-pad:22px;--pref-top:max(calc(var(--bs-top-clearance) + 10px),calc(50% - 278px));
  top:var(--pref-top);transform:translateX(-50%);width:min(600px,calc(100% - 20px));overflow:hidden;
  max-height:min(614px,calc(100% - var(--pref-top) - 14px));background:var(--dsw-alias-bg-layer-2);
  color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.45
}
.bs-settings-dialog .bs-apple-head,.bs-tag-window .bs-apple-head{padding:17px var(--pref-pad) 8px}
.bs-settings-dialog .bs-apple-title,.bs-tag-window .bs-apple-title{font-size:18px;letter-spacing:-.02em}
.bs-settings-tabs{flex:none;display:flex;gap:6px;padding:0 var(--pref-pad);box-shadow:0 1px 0 var(--dsw-alias-border-l1)}
.bs-settings-tab{display:flex;position:relative;align-items:center;justify-content:center;gap:7px;flex:1;min-width:0;min-height:42px;padding:0 4px;font:inherit;cursor:pointer;border:0;background:transparent;color:var(--dsw-alias-label-secondary)}
.bs-settings-tab:hover{color:var(--dsw-alias-label-primary)}
.bs-settings-tab[aria-selected=true]{font-weight:600;color:var(--dsw-alias-brand-primary)}
.bs-settings-tab[aria-selected=true]::after{content:"";position:absolute;bottom:-1px;left:6px;right:6px;background:currentColor;height:2px;border-radius:4px}
.bs-settings-body{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;padding:18px var(--pref-pad) 22px}
.bs-pref-group,.bs-settings-cache{background:var(--dsw-alias-bg-base);box-shadow:0 0 0 1px var(--dsw-alias-border-l1);padding:1px 15px;border-radius:14px}
.bs-pref-caption,.bs-settings-cache,.bs-settings-dialog .bs-setting-toggle,.bs-settings-dialog .bs-setting-row,.bs-settings-dialog .bs-tts-field{display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:10px;min-width:0;color:inherit;font:inherit}
.bs-pref-caption{margin-bottom:9px}
.bs-pref-caption h3{font:inherit;font-weight:600;margin:0}
.bs-pref-caption .bs-type-reset{padding:3px 0 3px 8px}
.bs-pref-reading .bs-type-specimen{margin:0 0 14px;height:96px;background:var(--dsw-alias-bg-base);border-radius:14px}
.bs-pref-reading .bs-type-specimen p{width:100%;text-wrap:balance;white-space:pre-line}
.bs-settings-dialog .bs-setting-row,.bs-settings-dialog .bs-setting-toggle,.bs-settings-dialog .bs-tts-field{min-height:46px;padding:6px 0}
.bs-settings-dialog .bs-setting-label{color:inherit;font:inherit;flex:none}
.bs-settings-dialog :is(.bs-pref-group,.bs-voice-options) :is(select,input:not([type=checkbox],[type=range])){
  width:62%;min-width:0;max-width:100%;border:1px solid transparent;box-shadow:none;background-color:var(--dsw-alias-bg-layer-1);color:inherit;border-radius:8px;min-height:31px;padding-block:5px;padding-left:10px;font:inherit;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap
}
.bs-settings-dialog .bs-pref-group select:hover{background-color:var(--dsw-alias-interactive-bg-hover)}
.bs-settings-dialog :is(button,input,select,summary):focus-visible,.bs-tag-dialog :is(input,button):focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.bs-pref-font{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:0 12px}
.bs-pref-font .bs-setting-row{display:grid;grid-template-columns:86px minmax(0,1fr)}
.bs-settings-dialog .bs-pref-font .bs-setting-row select{width:100%}
.bs-pref-font .bs-text-button{font:inherit;font-size:12px;padding:6px 1px;color:var(--dsw-alias-brand-primary);border:none}
.bs-pref-font .bs-font-status{grid-column:1/-1;margin:0 0 9px}
.bs-pref-reading .bs-type-styles{gap:28px;padding:0}
.bs-pref-reading .bs-type-styles .bs-setting-row:first-child .bs-setting-select{width:calc(100% - 96px)}
.bs-pref-group>.bs-type-styles,.bs-pref-group>.bs-type-scale,.bs-pref-group>.bs-setting-row:last-child,.bs-pref-speech .bs-tts-field:not(:first-child),.bs-voice-options{border-top:1px solid var(--dsw-alias-border-l1)}
.bs-pref-reading .bs-type-scale{display:grid;align-items:center;grid-template-columns:96px 1fr 62px;padding:6px 0;min-height:46px}
.bs-pref-reading .bs-type-caption{display:contents}
.bs-pref-reading .bs-type-caption span{grid-column:3;grid-row:1;text-align:right}
.bs-pref-reading .bs-type-track{grid-row:1;grid-column:2;min-width:0;margin:0}
.bs-pref-reading .bs-segment{min-width:76px;font-size:12px}
.bs-settings-body .bs-settings-hint,.bs-settings-dialog .bs-theme-note{font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary);margin:10px 2px 0;overflow-wrap:anywhere}
.bs-settings-dialog .bs-theme-section{padding:2px 4px 16px}
.bs-settings-dialog .bs-theme-section+.bs-theme-section{padding-block:17px 0}
.bs-settings-dialog .bs-theme-preview{height:62px;border-radius:12px}
.bs-settings-dialog .bs-theme-options{grid-template-columns:repeat(6,minmax(0,1fr));gap:13px}
.bs-settings-dialog .bs-theme-heading{margin-bottom:14px}
.bs-settings-dialog .bs-theme-excerpt{margin-top:16px;white-space:pre-line;text-wrap:balance}
.bs-settings-dialog .bs-theme-sample{font-size:24px}
.bs-pref-connections,.bs-pref-speech{display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}
.bs-pref-connections .bs-pref-group .bs-settings-hint,.bs-pref-speech .bs-settings-hint{margin:0 0 9px}
.bs-pref-connections .bs-setting-toggle input{flex:none;appearance:none;width:36px;height:22px;border:0;background:color-mix(in srgb,currentColor 20%,transparent);color:inherit;border-radius:22px;padding:2px;cursor:pointer}
.bs-pref-connections .bs-setting-toggle input:checked{background:var(--dsw-alias-brand-primary)}
.bs-pref-connections .bs-setting-toggle input::after{content:"";display:block;width:18px;height:18px;border-radius:50%;background:var(--dsw-alias-label-primary-foreground,#fff);box-shadow:0 1px 4px #0003}
.bs-pref-connections .bs-setting-toggle input:checked::after{transform:translateX(14px)}
.bs-pref-speech .bs-local-status{padding:9px 0 6px;border-top:1px solid var(--dsw-alias-border-l1);font-size:12px}
.bs-pref-speech .bs-local-status .bs-settings-hint{margin:0;flex-basis:auto}
.bs-pref-speech .bs-local-voice{width:62%;min-width:0;flex-wrap:wrap}
.bs-pref-speech .bs-local-voice input{flex:1 1 110px}
.bs-pref-speech .bs-tts-field:has(.bs-local-voice){display:grid;grid-template-columns:1fr 62%}
.bs-pref-speech .bs-tts-field .bs-local-voice,.bs-pref-speech .bs-tts-field .bs-local-voice~*{width:100%;grid-column:2}
.bs-voice-options{width:100%}
.bs-voice-options summary{display:flex;align-items:center;justify-content:space-between;min-height:42px;cursor:pointer}
.bs-voice-options[open] summary svg{transform:rotate(90deg)}
.bs-settings-cache{flex-direction:column;align-items:stretch;gap:0}
.bs-audio-location{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;min-width:0;padding:11px 0}
.bs-audio-location+.bs-audio-location{border-top:1px solid var(--dsw-alias-border-l1)}
.bs-audio-location>div:first-child{min-width:0;flex:1 1 180px}
.bs-audio-location span{color:var(--dsw-alias-label-secondary);font-size:12px}
.bs-audio-location .bs-audio-path{display:block;margin-top:3px;overflow-wrap:anywhere;line-height:1.5;user-select:text;-webkit-user-select:text}
.bs-audio-location summary{display:flex;gap:4px;align-items:center;margin-top:3px;color:var(--dsw-alias-label-secondary);list-style:none;font-size:12px;cursor:pointer}
.bs-audio-location summary::-webkit-details-marker{display:none}
.bs-audio-location summary span{white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.bs-audio-location summary svg{flex:none}
.bs-audio-location details[open] svg{transform:rotate(90deg)}
.bs-audio-location summary:hover span{color:var(--dsw-alias-label-primary)}
.bs-audio-actions{display:flex;flex-wrap:wrap;gap:7px;align-items:center;margin-left:auto}
.bs-audio-actions .bs-button{font-size:12px;min-height:29px;padding:4px 11px;border-radius:15px}
.bs-audio-actions .bs-button.bs-audio-reset{box-shadow:none;color:var(--dsw-alias-state-business-primary);padding-inline:4px}
.bs-settings-foot{display:flex;align-items:center;flex-wrap:wrap;gap:9px;flex:none;padding:12px var(--pref-pad);border-top:1px solid var(--dsw-alias-border-l1);max-height:35%;overflow:auto}
.bs-settings-foot p{flex:1 1 170px;overflow-wrap:anywhere}
.bs-settings-actions{display:flex;gap:8px;margin-left:auto}
.bs-settings-actions button{min-width:78px}
@container bookshelf (max-width:540px){
  .bs-apple-dialog.bs-settings-dialog{--pref-pad:14px;--pref-top:max(calc(var(--bs-top-clearance) + 10px),calc(50% - 334px));max-height:min(682px,calc(100% - var(--pref-top) - 12px))}
  .bs-settings-tab{font-size:12px;gap:4px}
  .bs-settings-tab svg{display:none}
  .bs-settings-dialog .bs-theme-options{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}
  .bs-settings-dialog .bs-theme-preview{height:45px}
  .bs-pref-group,.bs-settings-cache{padding-inline:11px}
  .bs-pref-reading .bs-type-scale{display:flex;flex-direction:column;align-items:stretch;gap:2px}
  .bs-pref-reading .bs-type-caption{display:flex}
  .bs-pref-reading .bs-type-styles{gap:10px}
  .bs-pref-reading .bs-type-styles .bs-setting-row{display:flex;align-items:stretch;flex-direction:column;gap:3px}
  .bs-pref-reading .bs-type-styles .bs-setting-row .bs-setting-select,.bs-pref-reading .bs-type-styles .bs-setting-row:first-child .bs-setting-select{width:100%}
  .bs-pref-font .bs-setting-row{grid-template-columns:auto minmax(0,1fr)}
  .bs-pref-font{gap:0 6px}
  .bs-settings-dialog .bs-tts-field,.bs-pref-connections .bs-setting-row{flex-direction:column;align-items:stretch;gap:4px}
  .bs-settings-dialog .bs-pref-group :is(.bs-tts-field,.bs-setting-row) :is(input:not([type=checkbox]),select){width:100%}
  .bs-pref-speech .bs-tts-field:has(.bs-local-voice){display:flex}
  .bs-pref-reading .bs-segment{min-width:0}
}



/* Shelf actions and menus */
.bs-header{align-items:center}
.bs-header-actions{gap:6px}
.bs-root .bs-header-actions>.bs-icon-button{height:34px;width:34px;border-radius:50%;color:var(--dsw-alias-label-secondary)}
.bs-header-actions>.bs-icon-button:is(:hover,[aria-expanded=true]){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.bs-header-actions .bs-button,.bs-apple-dialog .bs-button,.bs-discussion-actions .bs-button{border-radius:999px;min-height:34px;padding-inline:14px}
.bs-import-trigger[aria-expanded=true] svg:last-child{transform:rotate(180deg)}
.bs-header-actions .bs-import-trigger{padding-right:11px}
.bs-tabs{padding-bottom:4px}
.bs-tab{padding:6px 12px;font-size:12px;background:var(--dsw-alias-bg-layer-1);border-color:transparent}
.bs-tab-count{font-size:11px}
.bs-tab[aria-pressed=true]{background:color-mix(in srgb,var(--dsw-alias-brand-primary) 12%,transparent);border-color:transparent;color:var(--dsw-alias-brand-primary);font-weight:600}
.bs-shelf-tools{border-bottom:none;padding-block:10px 16px}
.bs-search,.bs-apple-search,.bs-sort-select,.bs-layout-toggle{border-radius:11px;background-color:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-border-l1)}
.bs-search,.bs-apple-search{height:34px;padding-inline:11px}
.bs-sort-select{height:34px;padding-left:11px;font-size:12px}
.bs-layout-button{height:28px;width:31px;border-radius:8px}
.bs-layout-button[aria-pressed=true]{background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);box-shadow:0 1px 4px #0002}
.bs-root :is(.bs-more,.bs-delete,.bs-row-more){width:29px;height:29px;border-radius:50%}
.bs-more[aria-expanded=true],.bs-row-more[aria-expanded=true]{opacity:1}
.bs-row-more[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover)}
.bs-cover-wrap:has(.bs-cover-menu),.bs-row-actions:has(.bs-row-menu){z-index:10}
.bs-cover-menu,.bs-row-menu,.bs-import-menu,.bs-tag-filter-panel{
  position:absolute;z-index:12;display:flex;flex-direction:column;gap:2px;width:184px;padding:6px;overflow:auto;overscroll-behavior:contain;
  background:var(--dsw-specific-menu,var(--dsw-alias-bg-overlay));border:1px solid var(--dsw-alias-border-l1);border-radius:16px;
  box-shadow:0 3px 8px -2px #0001,0 16px 32px -10px #0003;backdrop-filter:var(--dsw-menu-backdrop-filter,blur(24px))
}
.bs-import-menu{width:300px}
.bs-root [role=menuitem]{display:flex;align-items:center;gap:11px;width:100%;flex:none;padding:9px 11px;border:0;border-radius:10px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.4;text-align:left;cursor:pointer;overflow-wrap:anywhere}
.bs-root [role=menuitem] svg{flex:none;color:var(--dsw-alias-label-secondary)}
.bs-root [role=menuitem]:is(:hover,:focus-visible){background:var(--dsw-alias-interactive-bg-hover);outline:none}
.bs-root [role=menu] [role=separator]{margin:3px 9px;flex:0 0 1px;background:var(--dsw-alias-border-l1)}
.bs-root .bs-row-menu-danger,.bs-root .bs-row-menu-danger svg{color:var(--dsw-alias-state-error-primary,#ce4545)}
.bs-root .bs-row-menu-danger:is(:hover,:focus-visible){background:color-mix(in srgb,currentColor 10%,transparent)}
.bs-import-menu-info strong{font-size:13px}
.bs-import-menu-info span{font-size:12px}
.bs-confirm,.bs-row-confirming{border-radius:12px}
.bs-confirm{gap:14px;backdrop-filter:blur(6px)}
.bs-confirm-button,.bs-row-confirm-button{border-radius:999px;min-height:30px;font-size:12px}
.bs-confirm-button.danger,.bs-row-confirm-button.danger{background:var(--dsw-alias-state-error-primary,#b93a3a);color:white}
.bs-apple-dialog,.bs-discussion-dialog{max-width:calc(100% - 20px);max-height:calc(100% - 28px);border-radius:20px;box-shadow:var(--dsw-elevation-prominent)}
.bs-apple-dialog{overflow:auto;overscroll-behavior:contain}
.bs-apple-head{padding:18px 18px 14px;align-items:center}
.bs-apple-title{font-size:16px;letter-spacing:-.01em}
.bs-apple-head .bs-icon-button,.bs-reader :is(.bs-settings-head,.bs-bookmarks-panel-title) .bs-icon-button{background:var(--dsw-alias-interactive-bg-hover);border-radius:50%}
.bs-apple-hint,.bs-audiobook-hint,.bs-rename-label,.bs-tag-section-title,.bs-apple-sub{font-size:12px;line-height:1.55}
.bs-apple-foot{padding-block:12px;flex-wrap:wrap}
.bs-apple-dialog .bs-rename-input,.bs-apple-dialog .bs-setting-select,.bs-apple-dialog .bs-setting-input,.bs-apple-notice,.bs-guide-shortcut kbd{border-radius:10px}
.bs-apple-dialog .bs-rename-input{min-width:0;min-height:34px;background:var(--dsw-alias-bg-base)}
.bs-apple-row{border-radius:11px;border-bottom-color:transparent}
.bs-apple-row:hover,.bs-tag-manage-row:hover{background:var(--dsw-alias-interactive-bg-hover)}
@supports (appearance:base-select){
  .bs-root select,.bs-root select::picker(select){appearance:base-select}
  .bs-root select{background-image:none;padding-right:10px;align-items:center;gap:7px}
  .bs-root select::picker-icon{font-size:10px;color:var(--dsw-alias-label-secondary)}
  .bs-root select::picker(select){padding:5px;margin-block:5px;background:var(--dsw-alias-bg-overlay);border:1px solid var(--dsw-alias-border-l1);border-radius:14px;box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-primary);max-height:min(340px,55vh);min-width:148px}
  .bs-root option{padding:8px 10px;border-radius:9px;font:inherit;font-size:13px}
  .bs-root option:is(:hover,:focus-visible){background:var(--dsw-alias-interactive-bg-hover)}
  .bs-root option:checked{color:var(--dsw-alias-brand-primary);font-weight:600}
}
@container bookshelf (max-width:540px){
  .bs-header{gap:10px;padding-inline:12px;padding-bottom:12px}
  .bs-header-actions{gap:3px}
  .bs-header-actions .bs-apple-button{padding-inline:9px}
  .bs-search{padding-inline:7px}
  .bs-sort-select{max-width:110px}
  .bs-apple-foot,.bs-apple-head{padding:12px}
  .bs-apple-dialog .bs-button{padding-inline:10px}
  .bs-row-confirming{flex-wrap:wrap}
  .bs-row-confirm-actions{margin-left:auto}
}



/* Reader chrome never changes the page box while fading. */
.bs-reader-bar{border-color:transparent;padding-inline:12px}
.bs-reader-title-wrap{text-align:center}
.bs-reader-bar .bs-icon-button,.bs-page-nav .bs-icon-button{border-radius:50%}
.bs-reader-bar .bs-icon-button[aria-pressed=true]{color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-interactive-bg-hover)}
.bs-reader-bar .bs-icon-button[aria-pressed=true]:has(svg){box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l1)}
@container bookshelf (min-width:721px){
  .bs-reader-bar{grid-template-columns:minmax(0,1fr) minmax(0,36%) minmax(0,1fr)}
  .bs-reader-controls{min-width:0;overflow-x:auto;justify-content:safe flex-end;scrollbar-width:none}
  .bs-reader-controls>*{flex:none}
  .bs-reader-bar:has(.bs-pdf-tools){grid-template-columns:1fr minmax(0,24%) 1fr}
}
.bs-reader-focus:not(:fullscreen){padding-top:var(--bs-top-clearance)}
.bs-reader>.bs-popover-backdrop{top:calc(var(--bs-popover-top) - 8px);z-index:10}
.bs-reader :is(.bs-bookmarks-panel,.bs-reader-settings,.bs-annotation-menu){z-index:11}
.bs-reader-focus :is(.bs-epub-toc,.bs-toc-shade){display:none}
.bs-toc-shade{display:none}
@container bookshelf (max-width:720px){
  .bs-epub-toc{width:min(86%,290px);padding-top:10px}
  .bs-toc-shade{display:block;position:absolute;inset:0;background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,transparent);z-index:3}
}
.bs-pdf-fit{display:flex;gap:4px;border-radius:11px;padding:3px;margin-block:8px;background:var(--dsw-alias-interactive-bg-hover)}
.bs-pdf-fit .bs-text-button{flex:1;border:0;border-radius:9px}
.bs-pdf-fit .bs-text-button[aria-pressed=true]{background:var(--dsw-alias-bg-base);box-shadow:0 1px 3px #0002}
@container bookshelf (max-width:910px){
  .bs-reader-bar:has(.bs-pdf-tools) .bs-divider{display:none}
  .bs-reader-bar:has(.bs-pdf-tools) .bs-reader-controls{gap:1px}
}
@container bookshelf (max-width:395px){
  .bs-reader-bar .bs-divider,.bs-pdf-tools .bs-control-label{display:none}
  .bs-reader-controls{gap:0}
}
.bs-page-nav{display:flex;align-items:center;justify-content:center;gap:4px;flex:0 0 32px;font-variant-numeric:tabular-nums}
.bs-page-nav .bs-percent{position:absolute;right:15px}
.bs-page-number{border:none;border-radius:20px;background:transparent;cursor:pointer;min-width:66px;font:inherit;font-size:12px;line-height:28px;padding-inline:11px;font-variant-numeric:tabular-nums}
.bs-page-number:hover,.bs-page-number[aria-expanded=true]{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}
.bs-page-number:focus-visible,.bs-page-jump input:focus-visible{outline:2px solid var(--dsw-alias-brand-primary)}
.bs-page-jump,.bs-seek-preview{position:absolute;z-index:13;bottom:50px;left:50%;transform:translateX(-50%);background:var(--dsw-alias-bg-overlay);border:1px solid var(--dsw-alias-border-l1);border-radius:16px;box-shadow:0 10px 34px -12px #0004,0 2px 6px #0001;color:var(--dsw-alias-label-primary);white-space:nowrap;font-size:13px}
.bs-page-jump{width:max-content;display:flex;align-items:center;justify-content:center;gap:10px;max-width:calc(100% - 16px);flex-wrap:wrap;padding:12px 10px 12px 16px}
.bs-page-jump input{width:76px;padding:7px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;margin-left:12px;color:inherit;background:var(--dsw-alias-bg-base);font:inherit}
.bs-page-jump span{color:var(--dsw-alias-label-secondary)}
.bs-page-jump .bs-button{color:var(--dsw-alias-brand-primary)}
.bs-seek-preview{bottom:17px;padding:6px 11px;pointer-events:none;font-variant-numeric:tabular-nums}
.bs-progress:not(:hover,:focus-visible,:has(output)) :is(.bs-progress-fill,.bs-progress-thumb),.bs-progress:not(:hover,:focus-visible,:has(output))::before{opacity:.32;height:2px;top:6px}
.bs-progress:not(:hover,:focus-visible,:has(output)) .bs-progress-thumb{opacity:0}
.bs-reader .bs-tts-overlay{bottom:50px;max-height:calc(100% - var(--bs-popover-top) - 56px)}
.bs-tts-panels{min-height:0;overflow:auto;overscroll-behavior:contain;padding:4px}
.bs-tts-settings{padding:14px;gap:12px}
.bs-tts-settings .bs-tts-field{flex:1 1 140px;min-width:0;font-size:12px;gap:6px}
.bs-tts-settings :is(select,input){max-width:100%;min-height:30px}
.bs-tts-dock :is(.bs-button,.bs-tts-select),.bs-tts-settings .bs-button{border-radius:20px}
.bs-tts-dock .bs-tts-voice{display:block;text-overflow:ellipsis}
.bs-tts-dock .bs-icon-button{border-radius:50%}
.bs-tts-dock .bs-icon-button:first-child{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.bs-selection-menu{max-height:calc(100% - 16px);overflow:auto;overscroll-behavior:contain;padding:6px}
.bs-selection-menu>*{flex:none}
.bs-selection-preview{font-size:12px;padding:6px 10px 8px}
.bs-root .bs-selection-item:disabled{color:var(--dsw-alias-label-secondary);opacity:.5;cursor:default}
@container bookshelf (max-width:420px){
  .bs-tts-dock{gap:1px}
  .bs-tts-dock .bs-tts-status{display:none}
  .bs-tts-dock .bs-tts-voice{flex:0 1 auto;min-width:0}
  .bs-tts-dock .bs-tts-voice::after{content:attr(aria-label);font-size:12px}
  .bs-tts-dock .bs-tts-voice{font-size:0}
  .bs-page-jump{gap:6px;padding:9px}
  .bs-page-jump input{width:62px;margin-left:6px;padding:7px 4px}
  .bs-page-jump .bs-button{padding-inline:9px}
}
.bs-reader .bs-bookmarks-panel{max-width:calc(100% - 32px);max-height:calc(100% - var(--bs-popover-top) - 16px)}
.bs-reader :is(.bs-reader-settings,.bs-annotation-menu,.bs-bookmarks-panel,.bs-tts-settings,.bs-selection-menu){border-radius:16px;background:var(--dsw-alias-bg-overlay);box-shadow:0 0 0 1px var(--dsw-alias-border-l1),0 14px 40px -12px rgba(0,0,0,.21)}
.bs-reader .bs-annotation-menu{max-width:calc(100% - 28px);padding:14px;gap:11px}
.bs-annotation-tabs,.bs-aside-tabs{background:var(--dsw-alias-interactive-bg-hover);border:0;border-radius:11px;padding:3px;gap:1px}
.bs-aside-tabs{margin:0 12px 8px}
.bs-aside-tab,.bs-annotation-tab{padding:6px 4px;border-radius:8px}
.bs-aside-tab[aria-selected=true],.bs-annotation-tab[aria-selected=true]{background:var(--dsw-alias-bg-base);box-shadow:0 1px 3px #0002}
.bs-aside-scroll{padding:4px 12px 32px}
.bs-toc-search{flex:none;margin:0 12px 6px}
.bs-reading-search,.bs-reading-sort{height:30px;border-radius:9px;padding-inline:9px;font-size:12px}
.bs-toc-label,.bs-bookmark-main,.bs-selection-item{font-size:13px;padding-block:7px;border-radius:9px}
.bs-toc-label[aria-current=true]{background:var(--dsw-specific-sidebar-nav-item-active);color:var(--dsw-alias-brand-primary)}
.bs-pdf-scroll[data-mode=single][data-swipe=true]{touch-action:pan-y pinch-zoom}
@media (hover:hover) and (pointer:fine){
  .bs-reader-bar:not(:hover,:has(:focus-visible,.bs-reader-controls [aria-expanded=true])) :is(.bs-reader-controls,.bs-reader-navigation,.bs-reader-sub),
  .bs-page-nav:not(:hover,:focus-within)>.bs-icon-button,.bs-reader-focus:not(:has(.bs-page-nav:hover)) .bs-focus-controls:not(:hover,:has(:focus-visible)){
    animation:bs-quiet .28s ease 2.6s forwards
  }
}
@keyframes bs-quiet{to{opacity:0}}
@media (prefers-reduced-motion:reduce){.bs-reader-bar *,.bs-page-nav>.bs-icon-button,.bs-reader .bs-focus-controls{animation-duration:0s!important}}



`

    const READING_CSS = `
@layer readerDefaults {
html.bb-paged{touch-action:pan-y pinch-zoom;overscroll-behavior-x:none}
html{font-family:var(--bb-font-family,'Iowan Old Style','Palatino Linotype','Songti SC','STSong','Noto Serif SC','Noto Serif CJK SC',serif);}
:root{color-scheme:var(--bb-scheme,light);font-size:var(--bb-font-size,19px)!important}
html,body{margin:0;padding:0;background:var(--bb-bg,transparent)}
body{max-width:var(--bb-max-width,46rem);margin:0 auto;padding:var(--bb-padding-y,44px) var(--bb-padding-x,34px) 120px;color:var(--bb-fg,#1f2328);font-size:1em;font-weight:var(--bb-font-weight,normal);font-style:var(--bb-font-style,normal);line-height:var(--bb-line-height,1.85);text-align:justify;overflow-wrap:break-word;hyphens:auto}
html.bb-custom-font body{font-family:var(--bb-prose-font)!important}
html.bb-custom-weight body{font-weight:var(--bb-font-weight)!important}
html.bb-custom-italic body{font-style:italic!important}
html.bb-custom-leading body,html.bb-custom-leading body :is(p,li,blockquote,dd){line-height:var(--bb-line-height)!important}
body > :first-child{margin-top:0}
h1,h2,h3,h4,h5,h6{margin:1.55em 0 .65em;font-weight:600;line-height:1.35;text-align:left;text-wrap:balance}
h1{font-size:1.6em}h2{font-size:1.34em}h3{font-size:1.16em}
p{margin:0 0 .95em}
a{color:var(--bb-accent,#3155d8);text-decoration:underline;text-underline-offset:2px;text-decoration-thickness:.06em}
img{display:block;max-width:100%;height:auto;margin:1.1em auto}
.bb-cover{display:flex;flex-direction:column;align-items:center;gap:1em;margin:0}
.bb-cover img{max-width:100%;max-height:calc(100vh - 90px);width:auto;height:auto;margin:0 auto}
figure{margin:1.2em 0}
figcaption{font-size:.85em;line-height:1.5;text-align:center;color:var(--bb-muted)}
blockquote{margin:1.1em 0;padding:.15em 0 .15em 1.05em;border-left:3px solid var(--bb-border);color:var(--bb-muted)}
blockquote p{margin-bottom:.5em}
pre,code,kbd,samp{font-family:ui-monospace,'SFMono-Regular',Menlo,monospace;font-size:.86em}
pre{margin:1em 0;padding:.85em 1em;border:1px solid var(--bb-border);border-radius:8px;background:var(--bb-code-bg);white-space:pre-wrap;overflow-wrap:anywhere;text-align:left}
code{padding:.1em .3em;border-radius:4px;background:var(--bb-code-bg)}
pre code{font-size:inherit;padding:0;background:transparent}
hr{margin:2em 0;border:0;border-top:1px solid var(--bb-border)}
.bb-table-wrap{max-width:100%;overflow-x:auto;scrollbar-width:thin}
.bb-table-wrap table{margin:.4em 0}
table{margin:1em 0;border-collapse:collapse;max-width:100%;font-size:.92em}
th,td{padding:5px 9px;border:1px solid var(--bb-border);text-align:left;vertical-align:top}
th{background:var(--bb-code-bg);font-weight:600}
ul,ol{margin:.4em 0 1em;padding-left:1.5em}
li{margin:.18em 0}
dt{font-weight:600}dd{margin:0 0 .6em 1.4em}
:where([role="doc-footnote"],[role="doc-endnote"],[epub\\:type~="footnote"],[epub\\:type~="endnote"]){font-size:.85em;line-height:1.5}
sup,sub{line-height:0}
::selection{background:rgba(80,130,240,.26)}
}
`

    const READER_FONTS = {
      serif: "'Iowan Old Style','Palatino Linotype','Songti SC','STSong','Noto Serif SC','Noto Serif CJK SC',serif",
      sans: "-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Hiragino Sans GB','Microsoft YaHei',sans-serif",
      mono: "ui-monospace,'SFMono-Regular',Menlo,Consolas,monospace",
    }

    const PAGE_MARGINS = {
      standard: { pageX: '40px', pageY: '40px', scrollX: '40px', scrollY: '44px', maxWidth: '46rem' },
      compact: { pageX: '32px', pageY: '36px', scrollX: '32px', scrollY: '42px', maxWidth: '50rem' },
      fill: { pageX: '8px', pageY: '28px', scrollX: '8px', scrollY: '36px', maxWidth: 'none' },
    }

    function marginPixels(value) {
      return typeof value === 'number' ? value : parseInt((PAGE_MARGINS[value] || PAGE_MARGINS.standard).pageX, 10)
    }

    // A custom horizontal margin has the same geometry as the old presets
    // at 8, 32 and 40px. Keep vertical padding modest on small screens.
    function pageMargins(value) {
      if (typeof value !== 'number') return PAGE_MARGINS[value] || PAGE_MARGINS.standard
      const preset = Object.values(PAGE_MARGINS).find(margin => margin.pageX === value + 'px')
      if (preset) return preset
      const pageY = value < 32 ? 28 + (value - 8) / 3 : Math.min(40, 36 + (value - 32) / 2)
      return { ...PAGE_MARGINS.standard, pageX: value + 'px', pageY: Math.round(pageY) + 'px' }
    }

    const DEFAULT_READING_SETTINGS = {
      fontFamily: 'publisher',
      fontName: '',
      fontWeight: 0,
      fontStyle: 'normal',
      fontSize: 19,
      lineHeight: 1.85,
      pageMargin: 'standard',
      theme: 'auto',
      pageMode: 'paged',
      pageSpread: 'auto',
    }

    // Inline typography for UI specimens that sit outside the chapter iframe
    // but must read with the same font, weight, size and leading as the page.
    function readingTypographyStyle(settings) {
      return {
        fontFamily: readingFonts ? readingFonts.fontStack(settings) : READER_FONTS[settings.fontFamily] || READER_FONTS.serif,
        fontWeight: settings.fontWeight ? String(settings.fontWeight) : 'normal',
        fontStyle: settings.fontStyle === 'italic' ? 'italic' : 'normal',
        fontSize: `${Math.min(30, Math.max(12, Math.round(settings.fontSize || 19)))}px`,
        lineHeight: String(Math.min(2.5, Math.max(1.2, settings.lineHeight || 1.85))),
      }
    }

    // Fallbacks match the DSH desktop palettes so a build without the token
    // stylesheet still looks native instead of inventing warm paper tones.
    const READING_THEMES = {
      light: {
        fg: '#0f1115',
        bg: '#ffffff',
        muted: '#61666b',
        border: 'rgba(0,0,0,.10)',
        accent: '#0f1115',
        codeBg: '#f1f3f5',
        scheme: 'light',
      },
      dark: {
        fg: '#f9fafb',
        bg: '#151517',
        muted: '#cfd3d6',
        border: 'rgba(255,255,255,.12)',
        accent: '#f9fafb',
        codeBg: '#232324',
        scheme: 'dark',
      },
    }

    const DSH_ALIAS_PROBES = {
      bg: '--dsw-alias-bg-base',
      fg: '--dsw-alias-label-primary',
      muted: '--dsw-alias-label-secondary',
      border: '--dsw-alias-border-l1',
      accent: '--dsw-alias-brand-primary',
      codeBg: '--dsw-alias-bg-layer-2',
    }

    function dshPrefersDark() {
      if (typeof document === 'undefined') return false
      if (document.body && document.body.hasAttribute('data-ds-dark-theme')) return true
      const root = document.documentElement
      if (root?.style?.colorScheme === 'dark') return true
      if (root?.style?.colorScheme === 'light') return false
      if (typeof matchMedia === 'function') {
        const media = matchMedia('(prefers-color-scheme: dark)')
        if (media && media.matches === true) return true
      }
      return false
    }

    // Live tokens cover the active scheme exactly, including user theme
    // overrides and custom registered themes.
    function dshLivePalette() {
      if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return null
      const body = document.body
      if (!body) return null
      const styles = getComputedStyle(body)
      const read = (name) => (styles.getPropertyValue(name) || '').trim()
      const fg = read(DSH_ALIAS_PROBES.fg)
      const bg = read(DSH_ALIAS_PROBES.bg)
      if (fg === '' || bg === '') return null
      const dark = dshPrefersDark()
      return {
        mode: 'auto',
        fg,
        bg,
        muted: read(DSH_ALIAS_PROBES.muted) || READING_THEMES[dark ? 'dark' : 'light'].muted,
        border: read(DSH_ALIAS_PROBES.border) || READING_THEMES[dark ? 'dark' : 'light'].border,
        accent: read(DSH_ALIAS_PROBES.accent) || fg,
        codeBg: read(DSH_ALIAS_PROBES.codeBg) || READING_THEMES[dark ? 'dark' : 'light'].codeBg,
        scheme: dark ? 'dark' : 'light',
      }
    }

    // Appearance belongs to this device, like the shelf layout. Keep it out
    // of legacy settings.theme stored in individual books and typography defaults.
    const APPEARANCES = {
      auto: { label: 'themeAuto' },
      white: { label: 'themeWhite', scheme: 'light', bg: '#ffffff', fg: '#222326', muted: '#60636a', accent: '#315a91', codeBg: '#f4f5f7' },
      paper: { label: 'themePaper', scheme: 'light', bg: '#f6ecd7', fg: '#3f3022', muted: '#725c44', accent: '#855124', codeBg: '#eee1c7' },
      sage: { label: 'themeSage', scheme: 'light', bg: '#e2ecdf', fg: '#25392f', muted: '#506655', accent: '#275e49', codeBg: '#d5e3d3' },
      graphite: { label: 'themeGraphite', scheme: 'dark', bg: '#303133', fg: '#e6e2da', muted: '#b9b8b4', accent: '#efd2a2', codeBg: '#3d3e40' },
      midnight: { label: 'themeMidnight', scheme: 'dark', bg: '#10151f', fg: '#d1d9e6', muted: '#9fadc1', accent: '#a4c5fa', codeBg: '#1b2331' },
    }

    function themeProps(mode) {
      const props = { 'data-bs-theme': mode }
      if (mode === 'auto') return props
      const palette = readingPalette(mode)
      const dark = palette.scheme === 'dark'
      props.style = {
        colorScheme: palette.scheme,
        '--dsw-alias-state-error-primary': dark ? '#ffa49b' : '#a42b2b',
        '--dsw-alias-state-success-primary': dark ? '#96dcb3' : '#246645',
      }
      for (const [key, token] of Object.entries(DSH_ALIAS_PROBES)) props.style[token] = palette[key]
      return props
    }

    function useAppearance(scope, choices = APPEARANCES) {
      const key = 'bookshelf.appearance.' + scope + '.v1'
      const read = () => {
        try {
          const value = localStorage.getItem(key)
          if (Object.hasOwn(choices, value)) return value
        } catch { /* Private window: retain the current choice in memory. */ }
        return 'auto'
      }
      const [mode, setMode] = useState(read)
      useEffect(() => {
        const sync = event => {
          if (event.key === key || event.key === null) setMode(read())
        }
        window.addEventListener('storage', sync)
        return () => window.removeEventListener('storage', sync)
      }, [key, choices])
      return [mode, next => {
        setMode(next)
        try { localStorage.setItem(key, next) } catch {}
      }]
    }

    function ThemeChoices({ t, scope, value, onChange, defaults, compact = false, mini = false }) {
      // The auto swatch must still show DSH while its parent has a fixed theme.
      const tick = useThemeTick()
      const live = useMemo(() => readingPalette(), [tick])
      const selectedPalette = value === 'auto' ? live : APPEARANCES[value]
      const shelf = scope === 'shelf'
      const label = t(shelf ? 'shelfTheme' : 'readingTheme')
      return h('section', { className: 'bs-theme-section', 'data-scope': scope },
        mini ? h('div', { className: 'bs-type-caption' }, label, h('span', null, t(APPEARANCES[value].label))) : null,
        compact ? null : h('h3', { className: 'bs-theme-heading' }, label),
        h('div', { className: 'bs-theme-options', role: 'group', 'aria-label': label },
          Object.entries(APPEARANCES).map(([id, preset]) => {
            const { bg, fg, accent } = id === 'auto' ? live : preset
            const selected = value === id
            return h('button', {
              key: id, type: 'button', className: 'bs-theme-choice', 'data-choice': id,
              'aria-pressed': selected, title: t(preset.label), 'aria-label': t(preset.label), onClick: () => onChange(id),
            },
            h('span', { className: 'bs-theme-preview', 'aria-hidden': true, style: { background: bg, color: fg } },
              shelf
                ? h('svg', { width: 44, height: 36, viewBox: '0 0 44 36', fill: 'currentColor' },
                    h('rect', { x: 5, y: 7, width: 8, height: 23, rx: 1.5, opacity: .68 }),
                    h('rect', { x: 15, y: 3, width: 9, height: 27, rx: 1.5, fill: accent }),
                    h('path', { d: 'M17 8h5M17 10h5M7 26h4', stroke: bg, strokeWidth: 1.2 }),
                    h('rect', { x: 25, y: 9, width: 8, height: 22, rx: 1.5, transform: 'rotate(-18 25 9)', opacity: .45 }),
                    h('rect', { x: 2, y: 31, width: 40, height: 1.5, rx: .75, opacity: .3 }))
                : h('span', { className: 'bs-theme-sample' }, 'Aa'),
              selected && !mini ? h('span', { className: 'bs-theme-check' },
                svgIcon(11, [h('path', { key: 'tick', d: 'M5 12l4.5 4.5L19 7', strokeWidth: 3 })])) : null),
            mini ? null : t(preset.label))
          })),
        defaults ? h('p', {
          className: 'bs-theme-excerpt',
          style: { ...readingTypographyStyle(defaults), background: selectedPalette.bg, color: selectedPalette.fg },
        }, t('themeExcerpt')) : null,
        defaults ? h('p', { className: 'bs-theme-note' }, t('readingThemeHint')) : null)
    }

    function readingPalette(mode = 'auto') {
      if (mode !== 'auto' && Object.hasOwn(APPEARANCES, mode)) {
        const preset = APPEARANCES[mode]
        return { ...preset, border: READING_THEMES[preset.scheme].border, mode }
      }
      const live = dshLivePalette()
      if (live !== null) return live
      const dark = dshPrefersDark()
      return { ...READING_THEMES[dark ? 'dark' : 'light'], mode: 'auto' }
    }

    // ----- [prelude:helpers] -----
    // Transport/fetch wrappers, storage helpers and small formatting helpers
    // shared by the shelf and both readers.

    function transportBase() {
      // The Web page and the Desktop application both forward relative URLs:
      // the Web carrier serves them, and Desktop's `dsh-app://app` protocol
      // forwards unknown paths to its Host. Only a plain file document has no
      // forwarding surface, so it must reach the Host by its advertised origin.
      const protocol = typeof location === 'undefined' ? '' : location.protocol
      if (protocol === 'http:' || protocol === 'https:' || protocol === 'dsh-app:') return ''
      const transport = globalThis.__DSH_TRANSPORT__
      const raw = transport && typeof transport.streamBaseUrl === 'string' ? transport.streamBaseUrl : ''
      return raw.replace(/\/+$/, '')
    }

    function resourceUrl(base, path) {
      return base === '' ? path : `${base}/${path.replace(/^\/+/, '')}`
    }

    function absoluteServiceUrl(base, path) {
      if (base !== '') return resourceUrl(base, path)
      const documentBase = typeof document !== 'undefined' && typeof document.baseURI === 'string' ? document.baseURI : location.href
      return new URL(path, documentBase).href
    }

    async function parseResponse(response) {
      let payload
      const text = await response.text()
      if (text !== '') {
        try {
          payload = JSON.parse(text)
        } catch {
          payload = undefined
        }
      }
      if (!response.ok) {
        const message = payload && typeof payload.error === 'string' ? payload.error : `HTTP ${response.status}`
        const failure = new Error(message)
        // Callers that classify failures (the local speech form keys its copy on
        // the code) need the status; it is otherwise lost behind the message.
        failure.status = response.status
        throw failure
      }
      return payload
    }

    async function requestJson(base, path, options) {
      const response = await fetch(resourceUrl(base, `${API_ROOT}${path}`), options)
      return parseResponse(response)
    }

    // Outlive reader unmounts: reopening must not race the previous save.
    const stateWrites = new Map()

    async function readBookState(base, id) {
      const url = resourceUrl(base, `${API_ROOT}/books/${id}/state`)
      await stateWrites.get(url)
      const response = await fetch(url, { cache: 'no-store' })
      const payload = await parseResponse(response)
      if (payload?.state === null) return {}
      if (!payload?.state || typeof payload.state !== 'object' || Array.isArray(payload.state)) {
        throw new Error('Invalid reading state response')
      }
      return payload.state
    }

    // Sliders update the sample on every frame. Serialize writes and keep
    // only the latest pending position, even if the dialog closes mid-drag.
    const defaultWrites = new Map()
    async function readDefaults(base) {
      await defaultWrites.get(base)?.pending.catch(() => undefined)
      const payload = await requestJson(base, '/settings')
      return payload && payload.settings && typeof payload.settings === 'object' && !Array.isArray(payload.settings)
        ? payload.settings
        : {}
    }

    function writeDefaults(base, settings) {
      let queue = defaultWrites.get(base)
      if (queue) {
        queue.next = settings
        return queue.pending
      }
      queue = { next: settings }
      defaultWrites.set(base, queue)
      queue.pending = (async () => {
        try {
          while (queue.next) {
            const snapshot = queue.next
            queue.next = null
            try { await saveDefaults(base, snapshot) }
            catch (error) { if (!queue.next) throw error }
          }
        } finally {
          defaultWrites.delete(base)
        }
      })()
      return queue.pending
    }

    async function saveDefaults(base, settings) {
      const response = await fetch(resourceUrl(base, `${API_ROOT}/settings`), {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ settings }),
      })
      await parseResponse(response)
    }

    function writeBookState(base, id, patch, keepalive = false) {
      const url = resourceUrl(base, `${API_ROOT}/books/${id}/state`)
      const body = JSON.stringify(patch)
      const pending = (stateWrites.get(url) || Promise.resolve()).then(async () => {
        const response = await fetch(url, {
          method: patch.markEdits ? 'PATCH' : 'PUT',
          headers: { 'content-type': 'application/json' },
          body,
          keepalive,
        })
        const saved = (await parseResponse(response))?.state
        if (!saved || typeof saved !== 'object' || Array.isArray(saved) ||
            patch.markEdits?.some(edit => !Array.isArray(saved[edit.collection]))) {
          throw new Error('Invalid reading state response')
        }
        return saved
      })
      // A failed request is reported by its caller, but must not block later saves.
      const settled = pending.catch(() => undefined)
      stateWrites.set(url, settled)
      settled.then(() => {
        if (stateWrites.get(url) === settled) stateWrites.delete(url)
      })
      return pending
    }

    async function putBookCover(base, id, cover, signal) {
      if (!cover || typeof cover.type !== 'string' || !cover.data || cover.data.length === 0) return false
      const response = await fetch(resourceUrl(base, `${API_ROOT}/books/${id}/cover`), {
        method: 'PUT',
        headers: { 'content-type': cover.type },
        body: cover.data, signal,
      })
      if (!response.ok) return false
      return (await parseResponse(response))?.cover
    }

    function newBookmarkId() {
      if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') return globalThis.crypto.randomUUID()
      return `bm-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
    }

    function formatBytes(bytes) {
      if (!Number.isFinite(bytes) || bytes <= 0) return ''
      if (bytes < 1024) return `${bytes} B`
      if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`
      return `${(bytes / (1024 * 1024)).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`
    }

    function formatDate(value) {
      if (!Number.isFinite(value)) return ''
      try {
        return new Date(value).toLocaleDateString()
      } catch {
        return ''
      }
    }

    function formatOf(file) {
      const name = String(file.name || '').toLowerCase()
      if (name.endsWith('.pdf')) return 'pdf'
      if (name.endsWith('.epub')) return 'epub'
      const type = String(file.type || '').toLowerCase()
      if (type === 'application/pdf') return 'pdf'
      if (type === 'application/epub+zip' || type === 'application/epub') return 'epub'
      return null
    }

    function hashCode(text) {
      let hash = 0
      const value = String(text)
      for (let index = 0; index < value.length; index += 1) hash = (hash * 31 + value.charCodeAt(index)) >>> 0
      return hash
    }

    function readStoredLayout() {
      try {
        const stored = localStorage.getItem(LAYOUT_STORAGE_KEY)
        return SHELF_LAYOUTS.includes(stored) ? stored : 'grid'
      } catch {
        return 'grid'
      }
    }

    function storeLayout(value) {
      try {
        localStorage.setItem(LAYOUT_STORAGE_KEY, value)
      } catch {
        // Private browsing or a blocked storage area keeps the in-memory choice.
      }
    }

    // Shown on both the cover card and the list row so one status rule cannot
    // drift between the two arrangements.
    function bookPercent(book) {
      const progress = book.progress && typeof book.progress === 'object' ? book.progress : null
      return progress ? Math.min(1, Math.max(0, Number(progress.percent) || 0)) : 0
    }

    function bookStatus(book) {
      return STATUS_CATEGORIES.includes(book.status) ? book.status : book.progress ? 'reading' : 'unread'
    }

    function bookCoverUrl(book, base) {
      return book.cover && book.cover.updatedAt && book.id
        ? resourceUrl(base, `${API_ROOT}/books/${book.id}/cover?v=${book.cover.updatedAt}`)
        : ''
    }

    function shelfTitle(book, t) {
      return book.title?.trim() || book.name?.trim() || t('untitled')
    }

    function shelfSubtitle(book, t) {
      const status = bookStatus(book)
      const label = t(STATUS_LABEL_KEYS[status])
      const progress = status === 'reading' ? ` ${Math.round(bookPercent(book) * 100)}%` : ''
      return `${label}${progress} · ${book.author?.trim() || t('unnamedAuthor')}`
    }

    function coverStyle(book) {
      const hash = hashCode(`${book.title}|${book.author}`)
      const hue = hash % 360
      const second = (hue + 34) % 360
      return {
        backgroundImage: `linear-gradient(148deg, hsl(${hue} 40% 40%) 0%, hsl(${second} 44% 26%) 62%, hsl(${second} 40% 20%) 100%)`,
      }
    }

    function escapeHtml(value) {
      return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
    }

    function decodeAnchor(value) {
      try {
        return decodeURIComponent(value)
      } catch {
        return value
      }
    }

    function chapterLabel(t, index) {
      return t('chapterNumber', { number: index + 1 })
    }

    function chapterHasVisibleContent(html) {
      if (typeof html !== 'string' || html === '') return false
      const cleaned = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '')
      if (/<(img|image|svg|video|audio|canvas|object|embed)\b/i.test(cleaned)) return true
      const text = cleaned.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/gi, ' ').replace(/\s+/g, ' ').trim()
      return text !== ''
    }

    function htmlTextLength(html) {
      if (typeof html !== 'string' || html === '') return 0
      return html
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&[a-z#0-9]+;/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim().length
    }

    function buildChapterMetrics(chapters) {
      const weights = (chapters || []).map((chapter) => Math.max(1, htmlTextLength(chapter.html)))
      const total = weights.reduce((sum, weight) => sum + weight, 0) || 1
      const starts = []
      let running = 0
      for (const weight of weights) {
        starts.push(running)
        running += weight
      }
      return {
        total,
        textLengthFor: (index) => weights[index] || 0,
        percentFor(index, ratio) {
          if (weights.length === 0) return 0
          const safeIndex = Math.min(weights.length - 1, Math.max(0, index))
          const safeRatio = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0))
          return Math.min(1, Math.max(0, (starts[safeIndex] + weights[safeIndex] * safeRatio) / total))
        },
        chapterAt(value) {
          if (weights.length === 0) return { index: 0, ratio: 0 }
          const target = Math.min(1, Math.max(0, value)) * total
          for (let index = 0; index < weights.length; index += 1) {
            if (target <= starts[index] + weights[index]) {
              return { index, ratio: Math.min(1, Math.max(0, (target - starts[index]) / weights[index])) }
            }
          }
          return { index: weights.length - 1, ratio: 1 }
        },
      }
    }

    // ----- [prelude:module-loads] -----
    // Browser assets are imported on demand through the Host asset route.
    // Each loader caches one promise and retries after a failure.

    let pdfjsPromise = null
    let epubModulePromise = null
    let readingSnapshotPromise = null
    let readingFontsPromise = null
    let readingFonts = null

    function loadReadingFonts(base) {
      if (readingFontsPromise === null) {
        readingFontsPromise = import(absoluteServiceUrl(base, `${ASSET_ROOT}/reading-fonts.mjs?v=${ASSET_VERSION}`)).then(module => {
          readingFonts = module
          return module
        }).catch(error => {
          readingFontsPromise = null
          throw error
        })
      }
      return readingFontsPromise
    }

    let ttsSentencesPromise = null

    function loadTtsSentences(base) {
      if (ttsSentencesPromise === null) {
        ttsSentencesPromise = import(absoluteServiceUrl(base, `${ASSET_ROOT}/tts-sentences.mjs?v=${ASSET_VERSION}`)).catch((error) => {
          ttsSentencesPromise = null
          throw error
        })
      }
      return ttsSentencesPromise
    }

    function loadReadingSnapshot(base) {
      if (readingSnapshotPromise === null) {
        readingSnapshotPromise = import(absoluteServiceUrl(base, `${ASSET_ROOT}/reading-snapshot.mjs?v=${ASSET_VERSION}`)).catch((error) => {
          readingSnapshotPromise = null
          throw error
        })
      }
      return readingSnapshotPromise
    }

    function loadPdfjs(base) {
      if (pdfjsPromise === null) {
        pdfjsPromise = import(absoluteServiceUrl(base, `${ASSET_ROOT}/pdf.min.mjs`)).catch((error) => {
          pdfjsPromise = null
          throw error
        })
      }
      return pdfjsPromise
    }

    const pdfWorkerSources = new Map()

    /**
     * Supply PDF.js with a Blob module worker. A Blob worker works on the HTTP
     * page, Desktop's custom scheme, and a plain file document, where a direct
     * Worker URL may be refused. PDF.js terminates this worker when the loading
     * task is destroyed, so each open builds a fresh one. When even Blob
     * creation fails, fall back to PDF.js's own workerSrc/fake-worker path.
     */
    async function createPdfWorker(pdfjs, base) {
      const url = absoluteServiceUrl(base, `${ASSET_ROOT}/pdf.worker.min.mjs`)
      let source = pdfWorkerSources.get(url)
      if (source === undefined) {
        try {
          const response = await fetch(url)
          if (!response.ok) throw new Error(`HTTP ${response.status}`)
          source = await response.text()
          pdfWorkerSources.set(url, source)
        } catch (failure) {
          pdfjs.GlobalWorkerOptions.workerPort = null
          pdfjs.GlobalWorkerOptions.workerSrc = url
          console.error('bookshelf: PDF worker source failed', failure)
          return { worker: null, blobUrl: '' }
        }
      }
      let blobUrl = ''
      try {
        blobUrl = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
        const worker = new Worker(blobUrl, { type: 'module' })
        pdfjs.GlobalWorkerOptions.workerPort = worker
        return { worker, blobUrl }
      } catch (failure) {
        if (blobUrl !== '') URL.revokeObjectURL(blobUrl)
        pdfjs.GlobalWorkerOptions.workerPort = null
        pdfjs.GlobalWorkerOptions.workerSrc = url
        console.error('bookshelf: PDF worker bootstrap failed', failure)
        return { worker: null, blobUrl: '' }
      }
    }

    function releasePdfWorker(pdfjs, handle) {
      if (!handle) return
      const { worker, blobUrl } = handle
      if (worker && pdfjs.GlobalWorkerOptions.workerPort === worker) pdfjs.GlobalWorkerOptions.workerPort = null
      worker?.terminate()
      if (blobUrl) URL.revokeObjectURL(blobUrl)
    }

    function loadEpubModule(base) {
      if (epubModulePromise === null) {
        epubModulePromise = import(absoluteServiceUrl(base, `${ASSET_ROOT}/epub.mjs?v=${ASSET_VERSION}`)).catch((error) => {
          epubModulePromise = null
          throw error
        })
      }
      return epubModulePromise
    }

    // Dynamic browser modules shared by the readers' asynchronous paths. A
    // record keeps the loaded module object so later call sites can read it
    // synchronously after the reader awaited the preload; the cached promise
    // deduplicates concurrent loads and is dropped on failure so a retry
    // fetches the module again.
    const CLIENT_LIB_NAMES = ['text-index', 'clipboard', 'annotations', 'reading-list', 'highlights', 'selection-speech', 'tts-local-form']
    const clientLibs = new Map()

    function loadClientLib(base, name) {
      let record = clientLibs.get(name)
      if (record === undefined) {
        record = { module: null, promise: null, failedAttempts: 0 }
        clientLibs.set(name, record)
      }
      if (record.module !== null) return Promise.resolve(record.module)
      if (record.promise === null) {
        // Browsers can cache a failed import by URL for the lifetime of the page.
        const retry = record.failedAttempts ? `&retry=${record.failedAttempts}` : ''
        record.promise = import(absoluteServiceUrl(base, `${ASSET_ROOT}/lib/${name}.mjs?v=${ASSET_VERSION}${retry}`)).then((module) => {
          record.module = module
          return module
        }).catch((error) => {
          record.failedAttempts++
          record.promise = null
          throw error
        })
      }
      return record.promise
    }

    // Read a preloaded module object synchronously (render and event paths).
    function clientLib(name) {
      const record = clientLibs.get(name)
      return record === undefined ? null : record.module
    }

    // Resolve a shared module for a React surface. The preload above usually
    // answers synchronously; while an import is still in flight (or failed) the
    // surface renders its fallback instead of failing the whole panel.
    function useClientLib(base, name) {
      const [module, setModule] = useState(() => clientLib(name))
      useEffect(() => {
        if (module !== null) return undefined
        let cancelled = false
        loadClientLib(base, name)
          .then((loaded) => { if (!cancelled) setModule(loaded) })
          .catch((failure) => { console.error('bookshelf: client library failed', failure) })
        return () => { cancelled = true }
      }, [base, name, module])
      return module
    }

    // Warm browser modules the reader's async paths need. A failed import is
    // reported once and tolerated: the reader still opens, and a call site that
    // needs the module retries the load instead of failing the whole open.
    function preloadClientLibs(base, names = CLIENT_LIB_NAMES) {
      return Promise.all(names.map((name) => loadClientLib(base, name))).catch((failure) => {
        console.error('bookshelf: client library preload failed', failure)
        return []
      })
    }

    // ===== [ui] =====
    // Icons and the shared React widgets (reading controls, speech controls,
    // dialogs) that the readers and the shelf compose.

    const SIDEBAR_CSS = DISCUSSION_TEXT_CSS + `
.bsb-reader{display:flex;flex-direction:column;min-width:0;min-height:0;height:100%;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);font:inherit;container:discussion / size;--gutter:clamp(14px,5cqw,28px)}
.bsb-reader,.bsb-reader *{box-sizing:border-box}
.bsb-reader .bsb-header{padding:13px var(--gutter);border-bottom:1px solid var(--dsw-alias-border-l1);z-index:1}
.bsb-reader button,.bsb-reader select{font:inherit;font-size:13px;line-height:1.4;color:var(--dsw-alias-label-primary);background:transparent;cursor:pointer;border:0;padding:7px 10px;border-radius:8px;overflow-wrap:anywhere}
.bsb-reader button:hover:not(:disabled),.bsb-reader button[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover)}
.bsb-reader button:disabled{opacity:.5;cursor:default}
.bsb-reader :focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.bsb-tools{display:flex;align-items:center;gap:4px}
.bsb-tools>button{font-size:16px;font-weight:500;display:grid;place-items:center;width:32px;height:32px;padding:0;border-radius:50%}
.bsb-pop{position:absolute;top:calc(100% - 5px);right:12px;width:min(284px,100% - 24px);max-height:calc(100cqh - 82px);overflow:auto;overscroll-behavior:contain;padding:7px;display:flex;flex-direction:column;background:var(--dsw-specific-menu,var(--dsw-alias-bg-layer-2));backdrop-filter:var(--dsw-menu-backdrop-filter);box-shadow:var(--dsw-elevation-prominent);border-radius:15px}
.bsb-pop>*{flex:none}
.bsb-pop button{text-align:left}
.bsb-info{display:grid;gap:5px;padding:10px 9px 6px;margin-top:6px;border-top:1px solid var(--dsw-alias-border-l1);overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.5}
.bsb-info strong{color:var(--dsw-alias-label-primary)}
.bsb-control{display:flex;align-items:center;gap:10px;min-height:40px;padding:3px 10px;font-size:13px}
.bsb-control select{margin-left:auto;min-width:0;background:var(--dsw-alias-interactive-bg-hover);padding:5px 8px}
.bsb-control input{flex:1;min-width:0;width:0;accent-color:var(--dsw-alias-brand-primary)}
.bsb-control span{min-width:4ch;text-align:right;font-variant-numeric:tabular-nums}
.bsb-control+button{color:var(--dsw-alias-state-business-primary)}
.bsb-body{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:20px var(--gutter) 32px}
.bsb-footer{flex:none;display:flex;align-items:center;gap:8px;justify-content:space-between;padding:6px var(--gutter);border-top:1px solid var(--dsw-alias-border-l1);font-size:12px;line-height:1.5;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.bsb-footer span{max-height:4.5em;overflow:auto}
.bsb-footer [role=alert]{color:var(--dsw-alias-state-error-primary)}
.bsb-footer button,.bsb-empty>button:first-of-type{display:flex;align-items:center;justify-content:center;gap:6px;background:var(--dsw-alias-bg-layer-2);box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l1);border-radius:20px;padding:6px 13px;font-weight:500;flex:none}
.bsb-empty{display:flex;align-items:center;flex-direction:column;padding-top:16cqh;gap:9px;text-align:center;font-size:13px;color:var(--dsw-alias-label-secondary)}
.bsb-empty>*{flex:none}
.bsb-empty strong{font-size:16px;color:var(--dsw-alias-label-primary)}
.bsb-empty p{margin:0 0 8px;max-width:22em;line-height:1.6}
.bsb-picker{display:grid;width:100%;gap:4px}
.bsb-picker button{text-align:left}
@container discussion (width < 320px){.bsb-control{gap:4px;padding-inline:5px}.bsb-header .bsb-title{font-size:14px}.bsb-tools{gap:0}.bsb-footer button{padding-inline:8px}}
`

    function svgIcon(size, children, extra) {
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
          focusable: 'false',
          ...(extra || {}),
        },
        children,
      )
    }

    function BookIcon({ size = 18 }) {
      return svgIcon(size, [
        h('path', { key: 'a', d: 'M3.5 5.2c2.8-.9 5.4-.6 8.5 1.2 3.1-1.8 5.7-2.1 8.5-1.2v13.1c-2.8-.9-5.4-.6-8.5 1.2-3.1-1.8-5.7-2.1-8.5-1.2Z' }),
        h('path', { key: 'b', d: 'M12 6.4v13.1' }),
      ])
    }

    function ShelfIcon({ size = 20, active = false }) {
      return svgIcon(
        size,
        [
          h('path', { key: 'a', d: 'M3.5 5.2c2.8-.9 5.4-.6 8.5 1.2 3.1-1.8 5.7-2.1 8.5-1.2v13.1c-2.8-.9-5.4-.6-8.5 1.2-3.1-1.8-5.7-2.1-8.5-1.2Z' }),
          h('path', { key: 'b', d: 'M12 6.4v13.1' }),
        ],
        active ? { fill: 'currentColor', fillOpacity: 0.13 } : undefined,
      )
    }

    function PlusIcon({ size = 16 }) {
      return svgIcon(size, [h('path', { key: 'a', d: 'M12 5v14M5 12h14' })])
    }

    function ArrowLeftIcon({ size = 17 }) {
      return svgIcon(size, [h('path', { key: 'a', d: 'M19 12H5M11 6l-6 6 6 6' })])
    }

    function GridIcon({ size = 16 }) {
      return svgIcon(size, [
        h('rect', { key: 'a', x: 4, y: 4, width: 6.5, height: 6.5, rx: 1.4 }),
        h('rect', { key: 'b', x: 13.5, y: 4, width: 6.5, height: 6.5, rx: 1.4 }),
        h('rect', { key: 'c', x: 4, y: 13.5, width: 6.5, height: 6.5, rx: 1.4 }),
        h('rect', { key: 'd', x: 13.5, y: 13.5, width: 6.5, height: 6.5, rx: 1.4 }),
      ])
    }

    function ListIcon({ size = 17 }) {
      return svgIcon(size, [
        h('path', { key: 'a', d: 'M9 6h11M9 12h11M9 18h11' }),
        h('path', { key: 'b', d: 'M4.5 6h.01M4.5 12h.01M4.5 18h.01' }),
      ])
    }

    function ChevronLeftIcon({ size = 16 }) {
      return svgIcon(size, [h('path', { key: 'a', d: 'M15 5l-7 7 7 7' })])
    }

    function ChevronRightIcon({ size = 16 }) {
      return svgIcon(size, [h('path', { key: 'a', d: 'M9 5l7 7-7 7' })])
    }

    function ChevronDownIcon({ size = 12 }) {
      return svgIcon(size, [h('path', { key: 'a', d: 'M5 9l7 7 7-7' })])
    }

    function TrashIcon({ size = 14 }) {
      return svgIcon(size, [
        h('path', { key: 'a', d: 'M4 7h16M10 4h4M6.5 7l.8 13h9.4l.8-13' }),
        h('path', { key: 'b', d: 'M10 11v5M14 11v5' }),
      ])
    }

    function TagIcon({ size = 15 }) {
      return svgIcon(size, [
        h('path', { key: 'a', d: 'M4 4h7l9 9-7 7-9-9Z' }),
        h('circle', { key: 'b', cx: 8, cy: 8, r: 1.4 }),
      ])
    }

    function LinkIcon({ size = 16 }) {
      return svgIcon(size, [
        h('path', { key: 'a', d: 'M9.5 14.5 14.5 9.5' }),
        h('path', { key: 'b', d: 'M7.5 16.5 6 18a3.5 3.5 0 0 1-5-5l3-3a3.5 3.5 0 0 1 5 0' }),
        h('path', { key: 'c', d: 'M16.5 7.5 18 6a3.5 3.5 0 0 1 5 5l-3 3a3.5 3.5 0 0 1-5 0' }),
      ])
    }

    function MoreIcon({ size = 16 }) {
      return svgIcon(
        size,
        [
          h('circle', { key: 'a', cx: 5, cy: 12, r: 1.7 }),
          h('circle', { key: 'b', cx: 12, cy: 12, r: 1.7 }),
          h('circle', { key: 'c', cx: 19, cy: 12, r: 1.7 }),
        ],
        { fill: 'currentColor', stroke: 'none' },
      )
    }

    function SearchIcon({ size = 15 }) {
      return svgIcon(size, [
        h('circle', { key: 'a', cx: 10.5, cy: 10.5, r: 6.5 }),
        h('path', { key: 'b', d: 'm15.5 15.5 4.5 4.5' }),
      ])
    }

    function SettingsIcon({ size = 16 }) {
      return svgIcon(size, [
        h('path', { key: 'a', d: 'M4 7h8M16 7h4M4 17h4M12 17h8' }),
        h('circle', { key: 'b', cx: 14, cy: 7, r: 2.2 }),
        h('circle', { key: 'c', cx: 10, cy: 17, r: 2.2 }),
      ])
    }

    // Header info glyph: reopens the usage guide after the first run.
    function InfoIcon({ size = 16 }) {
      return svgIcon(size, [
        h('circle', { key: 'a', cx: 12, cy: 12, r: 8.6 }),
        h('path', { key: 'b', d: 'M12 10.9v5.3M12 7.8h.01' }),
      ])
    }

    function BookmarkIcon({ size = 17, filled = false }) {
      return svgIcon(
        size,
        [h('path', { key: 'a', d: 'M6.5 3.5h11a1 1 0 0 1 1 1v16L12 16.3 5.5 20.5v-16a1 1 0 0 1 1-1Z' })],
        filled ? { fill: 'currentColor', fillOpacity: 0.16 } : undefined,
      )
    }

    // Marker pen: the toolbar button and the panel row icon for highlights.
    function MarkerIcon({ size = 17 }) {
      return svgIcon(size, [
        h('path', { key: 'a', d: 'm9 11-6 6v3h9l3-3' }),
        h('path', { key: 'b', d: 'M13 15 22 6a2.1 2.1 0 0 0-3-3L10 12' }),
      ])
    }

    function UnderlineIcon({ size = 17 }) {
      return svgIcon(size, [
        h('path', { key: 'a', d: 'M6 4v6a6 6 0 0 0 12 0V4' }),
        h('path', { key: 'b', d: 'M4 20h16' }),
      ])
    }

    function ImmersiveIcon({ size = 16 }) {
      return svgIcon(size, [
        h('path', { key: 'a', d: 'M4 4h16v16H4z' }),
        h('path', { key: 'b', d: 'M8.5 8.5h7v7h-7z' }),
      ])
    }

    function FullscreenIcon({ size = 16 }) {
      return svgIcon(size, [
        h('path', { key: 'a', d: 'M8 3H3v5M16 3h5v5M21 16v5h-5M8 21H3v-5' }),
      ])
    }

    function MinimizeIcon({ size = 16 }) {
      return svgIcon(size, [
        h('path', { key: 'a', d: 'M3 8h5V3M21 8h-5V3M21 16h-5v5M3 16h5v5' }),
      ])
    }

    function CloseIcon({ size = 13 }) {
      return svgIcon(size, [h('path', { key: 'a', d: 'M6 6l12 12M18 6L6 18' })])
    }

    function ZoomOutIcon({ size = 16 }) {
      return svgIcon(size, [
        h('circle', { key: 'a', cx: 11, cy: 11, r: 6.4 }),
        h('path', { key: 'b', d: 'M20 20l-4.2-4.2M8.4 11h5.2' }),
      ])
    }

    function ZoomInIcon({ size = 16 }) {
      return svgIcon(size, [
        h('circle', { key: 'a', cx: 11, cy: 11, r: 6.4 }),
        h('path', { key: 'b', d: 'M20 20l-4.2-4.2M8.4 11h5.2M11 8.4v5.2' }),
      ])
    }

    function AlertIcon({ size = 26 }) {
      return svgIcon(size, [
        h('path', { key: 'a', d: 'M12 3.6 21 20H3Z' }),
        h('path', { key: 'b', d: 'M12 10v4.2M12 17.4h.01' }),
      ])
    }

    function Spinner({ small = false }) {
      return h('span', { className: small ? 'bs-spinner bs-spinner-small' : 'bs-spinner', 'aria-hidden': true })
    }

    // Annotation style helpers. The model itself lives in
    // assets/lib/annotations.mjs and is preloaded before the reader opens; the
    // literal fallback only covers the first frames before that preload and a
    // failed module load, and mirrors DEFAULT_ANNOTATION_STYLE field by field.
    const FALLBACK_ANNOTATION_STYLE = Object.freeze({
      mode: 'highlight',
      color: '#ffd23f',
      strength: 0.35,
      thickness: 2,
      underlineStyle: 'solid',
    })
    const ANNOTATION_UNDERLINE_STYLES = Object.freeze(['solid', 'dashed', 'dotted', 'wavy'])
    const ANNOTATION_COLOR_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

    function defaultAnnotationStyle() {
      const module = clientLib('annotations')
      return module !== null ? module.DEFAULT_ANNOTATION_STYLE : FALLBACK_ANNOTATION_STYLE
    }

    function normalizeAnnotationStyleValue(value) {
      const module = clientLib('annotations')
      if (module !== null) return module.normalizeAnnotationStyle(value)
      const source = value !== null && typeof value === 'object' && !Array.isArray(value) ? value : {}
      const mode = source.mode === 'highlight' || source.mode === 'underline' ? source.mode : FALLBACK_ANNOTATION_STYLE.mode
      const color = typeof source.color === 'string' && ANNOTATION_COLOR_PATTERN.test(source.color)
        ? source.color.toLowerCase()
        : FALLBACK_ANNOTATION_STYLE.color
      const strength = typeof source.strength === 'number' && Number.isFinite(source.strength)
        ? Math.round(Math.min(0.9, Math.max(0.05, source.strength)) * 100) / 100
        : FALLBACK_ANNOTATION_STYLE.strength
      const thickness = typeof source.thickness === 'number' && Number.isFinite(source.thickness)
        ? Math.round(Math.min(6, Math.max(1, source.thickness)))
        : FALLBACK_ANNOTATION_STYLE.thickness
      const underlineStyle = ANNOTATION_UNDERLINE_STYLES.includes(source.underlineStyle)
        ? source.underlineStyle
        : FALLBACK_ANNOTATION_STYLE.underlineStyle
      return { mode, color, strength, thickness, underlineStyle }
    }

    // The UI edits a hue slider plus a native colour input, so the stored
    // colour stays a plain hex string the model whitelists.
    function hueForAnnotationColor(color) {
      const match = ANNOTATION_COLOR_PATTERN.exec(typeof color === 'string' ? color : '')
      if (match === null) return 48
      let hex = match[0].slice(1).toLowerCase()
      if (hex.length === 3) hex = hex.split('').map((part) => part + part).join('')
      const red = parseInt(hex.slice(0, 2), 16) / 255
      const green = parseInt(hex.slice(2, 4), 16) / 255
      const blue = parseInt(hex.slice(4, 6), 16) / 255
      const maximum = Math.max(red, green, blue)
      const minimum = Math.min(red, green, blue)
      const delta = maximum - minimum
      if (delta === 0) return 0
      let hue
      if (maximum === red) hue = ((green - blue) / delta) % 6
      else if (maximum === green) hue = (blue - red) / delta + 2
      else hue = (red - green) / delta + 4
      return Math.round(((hue * 60) + 360) % 360)
    }

    function annotationColorForHue(hue) {
      const value = Number.isFinite(hue) ? ((hue % 360) + 360) % 360 : 0
      const saturation = 0.86
      const lightness = 0.55
      const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation
      const secondary = chroma * (1 - Math.abs(((value / 60) % 2) - 1))
      const offset = lightness - chroma / 2
      let red = 0
      let green = 0
      let blue = 0
      if (value < 60) { red = chroma; green = secondary }
      else if (value < 120) { red = secondary; green = chroma }
      else if (value < 180) { green = chroma; blue = secondary }
      else if (value < 240) { green = secondary; blue = chroma }
      else if (value < 300) { red = secondary; blue = chroma }
      else { red = chroma; blue = secondary }
      const channel = (part) => Math.round((part + offset) * 255).toString(16).padStart(2, '0')
      return `#${channel(red)}${channel(green)}${channel(blue)}`
    }

    // ----- [hooks:state] -----
    // Per-book reader state: initial load, optimistic save queue, exit flush.

    function mergeReadingPatches(older, newer) {
      const patch = { ...older, ...newer }
      if (older?.markEdits && newer?.markEdits) patch.markEdits = [...older.markEdits, ...newer.markEdits]
      return patch
    }

    function useReaderState(base, book) {
      const [state, setState] = useState(null)
      const [loadFailed, setLoadFailed] = useState(false)
      const [loadAttempt, setLoadAttempt] = useState(0)
      const [saveErrorKey, setSaveErrorKey] = useState('')
      const stateRef = useRef({})
      const loadedRef = useRef(false)
      const pendingRef = useRef(null)
      const inFlightRef = useRef(null)
      const timerRef = useRef(0)

      useEffect(() => {
        let cancelled = false
        stateRef.current = {}
        pendingRef.current = null
        loadedRef.current = false
        setState(null)
        setSaveErrorKey('')
        setLoadFailed(false)
        Promise.all([readBookState(base, book.id), loadClientLib(base, 'reading-marks')])
          .then(([value]) => {
            if (cancelled) return
            stateRef.current = value
            loadedRef.current = true
            setState(value)
          })
          .catch((failure) => {
            if (cancelled) return
            console.error('bookshelf: could not load reading state', failure)
            setLoadFailed(true)
          })
        return () => {
          cancelled = true
        }
      }, [base, book.id, loadAttempt])

      const flush = useCallback(
        function flushPending(keepalive = false) {
          if (inFlightRef.current !== null) {
            return inFlightRef.current.then((saved) => saved && flushPending(keepalive))
          }
          const patch = pendingRef.current
          if (patch === null || Object.keys(patch).length === 0) return Promise.resolve(true)
          pendingRef.current = null
          const request = writeBookState(base, book.id, patch, keepalive).then(
            (saved) => {
              if (patch.markEdits) {
                const marks = { bookmarks: saved.bookmarks || [], annotations: saved.annotations || [] }
                const reconciled = clientLib('reading-marks').applyMarkEdits(marks, pendingRef.current?.markEdits || [])
                stateRef.current = { ...stateRef.current, ...reconciled }
                setState(stateRef.current)
              }
              setSaveErrorKey('')
              return true
            },
            (failure) => {
              // Newer edits take precedence when retrying a failed write.
              pendingRef.current = mergeReadingPatches(patch, pendingRef.current)
              console.error('bookshelf: could not save reading state', failure)
              setSaveErrorKey(failure.message === 'reading mark limit reached' ? 'readingMarkLimit' : 'readingSaveFailed')
              return false
            },
          ).finally(() => { inFlightRef.current = null })
          inFlightRef.current = request
          return request
        },
        [base, book.id],
      )

      const save = useCallback(
        (patch, immediate = false) => {
          if (!loadedRef.current) return
          stateRef.current = patch.markEdits
            ? clientLib('reading-marks').applyMarkEdits(stateRef.current, patch.markEdits)
            : { ...stateRef.current, ...patch }
          setState(stateRef.current)
          pendingRef.current = mergeReadingPatches(pendingRef.current, patch)
          if (timerRef.current !== 0) {
            clearTimeout(timerRef.current)
            timerRef.current = 0
          }
          if (immediate) {
            flush()
          } else {
            timerRef.current = setTimeout(() => {
              timerRef.current = 0
              flush()
            }, 600)
          }
        },
        [flush],
      )

      useEffect(
        () => () => {
          if (timerRef.current !== 0) {
            clearTimeout(timerRef.current)
            timerRef.current = 0
          }
          flush(true)
        },
        [flush],
      )

      const editMark = useCallback((collection, id, value = null) => {
        save({ markEdits: [{ collection, id, value, token: newBookmarkId() }] }, true)
      }, [save])
      return { state, editMark, loadFailed, retryLoad: () => setLoadAttempt(value => value + 1), loaded: state !== null, stateRef, save, flush, saveErrorKey }
    }

    // ----- [ui:reader] -----
    // Reader chrome widgets: progress slider, bookmarks list and the settings
    // field groups shared by the popover and the shelf settings dialog.

    function ReadingProgress({ t, percent, onSeek }) {
      const [preview, setPreview] = useState(null)
      const pointerRef = useRef(null)
      const ratio = Math.min(1, Math.max(0, Number.isFinite(percent) ? percent : 0))

      const position = event => {
        const rect = event.currentTarget.getBoundingClientRect()
        return Math.min(1, Math.max(0, (event.clientX - rect.left) / Math.max(1, rect.width)))
      }
      const onPointerDown = event => {
        if (event.button !== 0 || pointerRef.current !== null) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        pointerRef.current = event.pointerId
        setPreview(position(event))
      }
      const onPointerMove = event => {
        if (pointerRef.current === event.pointerId) setPreview(position(event))
      }
      const onPointerUp = event => {
        if (pointerRef.current !== event.pointerId) return
        pointerRef.current = null
        setPreview(null)
        if (event.type === 'pointerup') onSeek(position(event))
      }
      const display = preview ?? ratio

      const onKeyDown = useCallback(
        (event) => {
          if (typeof onSeek !== 'function') return
          let next = ratio
          if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') next = ratio - 0.01
          else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') next = ratio + 0.01
          else if (event.key === 'PageDown') next = ratio + 0.1
          else if (event.key === 'PageUp') next = ratio - 0.1
          else if (event.key === 'Home') next = 0
          else if (event.key === 'End') next = 1
          else return
          event.preventDefault()
          onSeek(Math.min(1, Math.max(0, next)))
        },
        [onSeek, ratio],
      )

      const label = t('readingProgress')
      return h(
        'div',
        {
          className: 'bs-progress',
          role: 'slider',
          tabIndex: 0,
          'aria-label': label,
          'aria-valuemin': 0,
          'aria-valuemax': 100,
          'aria-valuenow': Math.round(ratio * 100),
          'aria-valuetext': `${Math.round(ratio * 100)}%`,
          title: `${label} · ${Math.round(ratio * 100)}%`,
          onPointerDown,
          onPointerMove,
          onPointerUp,
          onPointerCancel: onPointerUp,
          onLostPointerCapture: onPointerUp,
          onKeyDown,
        },
        preview !== null && h('output', { className: 'bs-seek-preview', style: { left: 'clamp(32px,' + display * 100 + '%,100% - 32px)' } }, Math.round(display * 100) + '%'),
        h('div', { className: 'bs-progress-fill', style: { width: `${display * 100}%` } }),
        h('div', { className: 'bs-progress-thumb', style: { left: `${display * 100}%` } }),
      )
    }

    function BookmarksList({ t, bookmarks, onSelect, onDelete }) {
      if (!Array.isArray(bookmarks) || bookmarks.length === 0) {
        return h('div', { className: 'bs-bookmark-empty' }, t('noBookmarks'))
      }
      return h(
        'div',
        null,
        bookmarks.map((bookmark) =>
          h(
            'div',
            { className: 'bs-bookmark-row', key: bookmark.id },
            h(
              'button',
              {
                type: 'button',
                className: 'bs-bookmark-main',
                title: bookmark.label,
                onClick: () => onSelect(bookmark),
              },
              bookmark.label || t('bookmark'),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'bs-bookmark-delete',
                title: t('deleteBookmark'),
                'aria-label': t('deleteBookmark'),
                onClick: () => onDelete(bookmark),
              },
              h(TrashIcon, { size: 12 }),
            ),
          ),
        ),
      )
    }

    // Annotation style popover: two categories (highlight / underline), each
    // with its own sub-options. The preview is exclusive: it only renders the
    // category being edited, so strength never shows up on an underline preview
    // and thickness never shows up on a highlight one.
    function AnnotationStyleMenu({ t, style, previewTypography, onChange, onClose }) {
      const fallback = defaultAnnotationStyle()
      const mode = style.mode === 'underline' ? 'underline' : 'highlight'
      const storedColor = typeof style.color === 'string' && ANNOTATION_COLOR_PATTERN.test(style.color) ? style.color : fallback.color
      const paint = storedColor.toLowerCase()
      const hue = hueForAnnotationColor(paint)
      const strength = Math.round(Math.min(0.9, Math.max(0.05, style.strength)) * 100)
      const thickness = Math.round(Math.min(6, Math.max(1, style.thickness)))
      const underlineStyle = ANNOTATION_UNDERLINE_STYLES.includes(style.underlineStyle) ? style.underlineStyle : fallback.underlineStyle
      const preview = mode === 'underline'
        ? {
            textDecorationLine: 'underline',
            textDecorationColor: paint,
            textDecorationThickness: `${thickness}px`,
            textDecorationStyle: underlineStyle,
          }
        : { backgroundColor: `color-mix(in srgb, ${paint} ${strength}%, transparent)` }
      const tab = (value, label) => h(
        'button',
        {
          key: value,
          type: 'button',
          role: 'tab',
          className: 'bs-annotation-tab',
          'aria-selected': mode === value,
          onClick: () => onChange({ mode: value }),
        },
        label,
      )
      const underlineOption = (value, label) => h(
        'button',
        {
          key: value,
          type: 'button',
          className: 'bs-segment',
          'aria-pressed': underlineStyle === value,
          onClick: () => onChange({ underlineStyle: value }),
        },
        label,
      )
      const colorRow = () => h(
        'div',
        { className: 'bs-setting-row' },
        h('span', { className: 'bs-setting-label' }, t('annotationColor')),
        h(
          'div',
          { className: 'bs-annotation-color-row' },
          h('input', {
            type: 'range',
            className: 'bs-annotation-hue',
            min: 0,
            max: 359,
            step: 1,
            value: hue,
            'aria-label': t('annotationColor'),
            title: t('annotationColor'),
            onChange: (event) => onChange({ color: annotationColorForHue(Number(event.target.value)) }),
          }),
          h('input', {
            type: 'color',
            className: 'bs-annotation-color-input',
            value: paint,
            'aria-label': t('annotationColorPick'),
            title: t('annotationColorPick'),
            onChange: (event) => onChange({ color: event.target.value }),
          }),
        ),
      )
      return h(
        React.Fragment,
        null,
        h('div', { className: 'bs-popover-backdrop', onClick: onClose }),
        h(
          'div',
          { className: 'bs-annotation-menu', role: 'dialog', 'aria-label': t('annotationStyle') },
          h(
            'div',
            { className: 'bs-settings-head' },
            h('span', { className: 'bs-settings-title' }, t('annotationStyle')),
            h(
              'button',
              { type: 'button', className: 'bs-icon-button', onClick: onClose, title: t('dismiss'), 'aria-label': t('dismiss') },
              h(CloseIcon),
            ),
          ),
          h(
            'div',
            { className: 'bs-annotation-tabs', role: 'tablist', 'aria-label': t('annotationMode') },
            tab('highlight', t('annotationHighlight')),
            tab('underline', t('annotationUnderline')),
          ),
          h('div', { className: 'bs-annotation-preview', 'data-mode': mode, style: { ...preview, ...(previewTypography || {}) } }, t('typeSample')),
          colorRow(),
          mode === 'highlight'
            ? h(
                'div',
                { className: 'bs-setting-row' },
                h('span', { className: 'bs-setting-label' }, t('annotationStrength'), h('span', { className: 'bs-annotation-value' }, `${strength}%`)),
                h('input', {
                  type: 'range',
                  className: 'bs-annotation-range bs-annotation-strength',
                  min: 5,
                  max: 90,
                  step: 1,
                  value: strength,
                  'aria-label': t('annotationStrength'),
                  title: t('annotationStrength'),
                  onChange: (event) => onChange({ strength: Number(event.target.value) / 100 }),
                }),
              )
            : h(
                React.Fragment,
                null,
                h(
                  'div',
                  { className: 'bs-setting-row' },
                  h('span', { className: 'bs-setting-label' }, t('annotationThickness'), h('span', { className: 'bs-annotation-value' }, `${thickness}px`)),
                  h('input', {
                    type: 'range',
                    className: 'bs-annotation-range bs-annotation-thickness',
                    min: 1,
                    max: 6,
                    step: 1,
                    value: thickness,
                    'aria-label': t('annotationThickness'),
                    title: t('annotationThickness'),
                    onChange: (event) => onChange({ thickness: Number(event.target.value) }),
                  }),
                ),
                h(
                  'div',
                  { className: 'bs-setting-row' },
                  h('span', { className: 'bs-setting-label' }, t('annotationUnderlineStyle')),
                  h(
                    'div',
                    { className: 'bs-segmented bs-annotation-underline-options', role: 'group', 'aria-label': t('annotationUnderlineStyle') },
                    ANNOTATION_UNDERLINE_STYLES.map((value) =>
                      underlineOption(value, t(`underline${value[0].toUpperCase()}${value.slice(1)}`))),
                  ),
                ),
              ),
        ),
      )
    }

    function ReadingItemIcon({ kind }) {
      if (kind === 'highlight') {
        return h('span', { className: 'bs-reading-icon bs-reading-icon-highlight' }, h(MarkerIcon, { size: 14 }))
      }
      if (kind === 'underline') {
        return h('span', { className: 'bs-reading-icon bs-reading-icon-underline' }, h(UnderlineIcon, { size: 14 }))
      }
      return h('span', { className: 'bs-reading-icon bs-reading-icon-bookmark' }, h(BookmarkIcon, { size: 14, filled: true }))
    }

    // Bookmark / highlight / underline rows for the reader aside. Items come
    // from assets/lib/reading-list.mjs (merge + sort + filter + counts), so this
    // component only renders one flat row per item.
    function ReadingList({ t, items, emptyLabel, onSelect, onDelete }) {
      if (!Array.isArray(items) || items.length === 0) {
        return h('div', { className: 'bs-reading-empty' }, emptyLabel)
      }
      return h(
        'div',
        { className: 'bs-reading-list' },
        items.map((item) =>
          h(
            'div',
            { key: item.id, className: 'bs-reading-row', 'data-kind': item.kind },
            h(
              'button',
              {
                type: 'button',
                className: 'bs-reading-main',
                title: item.label,
                onClick: () => onSelect(item),
              },
              h(ReadingItemIcon, { kind: item.kind }),
              h(
                'span',
                { className: 'bs-reading-text' },
                h('span', { className: 'bs-reading-label' }, item.label || t('untitled')),
                item.detail ? h('span', { className: 'bs-reading-detail' }, item.detail) : null,
              ),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'bs-reading-delete',
                title: t('deleteReadingItem'),
                'aria-label': t('deleteReadingItem'),
                onClick: () => onDelete(item),
              },
              h(TrashIcon, { size: 12 }),
            ),
          ),
        ),
      )
    }

    function ReadingSegmented({ label, options, value, onChange }) {
      return h(
        'div',
        { className: 'bs-setting-row' },
        h('span', { className: 'bs-setting-label' }, label),
        h(
          'div',
          { className: 'bs-segmented', role: 'group', 'aria-label': label },
          options.map((option) =>
            h(
              'button',
              {
                key: String(option.value),
                type: 'button',
                className: 'bs-segment',
                'aria-pressed': value === option.value,
                onClick: () => onChange(option.value),
                title: option.label,
              },
              option.label,
            ),
          ),
        ),
      )
    }

    function FontBrowser({ t, options, value, onSelect, settings, children }) {
      const [query, setQuery] = useState('')
      const match = query.trim().toLowerCase()
      const current = options.find(option => option.value === value)
      const visible = options.filter(option => option.label.toLowerCase().includes(match))
      return h('details', { className: 'bs-type-picker', onToggle: event => {
        const details = event.currentTarget
        if (!details.open) { setQuery(''); return }
        const list = details.querySelector('.bs-font-list')
        const active = list.querySelector('[aria-pressed="true"]')
        if (active) list.scrollTop += active.getBoundingClientRect().top - list.getBoundingClientRect().top - 40
      } },
        h('summary', null, t('fontFamily'),
          h('span', { style: { fontFamily: readingTypographyStyle(settings).fontFamily } }, current?.label),
          h(ChevronRightIcon, { size: 14 })),
        h('label', { className: 'bs-font-search' }, h(SearchIcon),
          h('input', { type: 'search', value: query, placeholder: t('findFont'), 'aria-label': t('findFont'),
            onChange: event => setQuery(event.target.value) })),
        h('div', { className: 'bs-font-list', role: 'group', 'aria-label': t('fontFamily') },
          visible.length ? visible.map(option => {
            const named = option.value.startsWith('font:')
            const family = named ? { fontName: option.label } : { fontFamily: option.value.slice(7) }
            const active = value === option.value
            return h('button', {
              key: option.value, className: 'bs-font-choice', type: 'button', value: option.value,
              'aria-pressed': active, onClick: () => { if (!active) onSelect(option.value) },
            },
            h('span', { 'aria-hidden': true, style: { fontFamily: readingTypographyStyle(family).fontFamily } }, t('fontSample')),
            h('span', null, option.label),
            active ? svgIcon(16, [h('path', { key: 'tick', d: 'M5 12l4.5 4.5L19 7', strokeWidth: 2.5 })]) : null)
          }) : h('p', { className: 'bs-font-status', role: 'status' }, t('noFontsFound'))),
        children)
    }

    function TypeScale({ label, value, min, max, step, display, smaller, larger, onChange }) {
      const change = number => onChange(Math.max(min, Math.min(max, Number(number.toFixed(2)))))
      const button = increase => {
        const title = increase ? larger : smaller
        return h('button', {
          type: 'button', className: 'bs-type-step', title, 'aria-label': title,
          disabled: increase ? value >= max : value <= min,
          onClick: () => change(value + (increase ? step : -step)),
        }, svgIcon(19, h('path', { d: increase ? 'M5 12h14M12 5v14' : 'M5 12h14', strokeWidth: 2.2 })))
      }
      return h('div', { className: 'bs-type-scale' },
        h('div', { className: 'bs-type-caption' }, label, h('span', null, display)),
        h('div', { className: 'bs-type-track' }, button(false),
          h('input', { type: 'range', min, max, step, value, 'aria-label': label, 'aria-valuetext': display,
            style: { '--bs-fill': (value - min) * 100 / (max - min) + '%' },
            onChange: event => change(event.target.valueAsNumber) }),
          button(true)))
    }

    function TypographyControls({ t, settings, onChange, reader = false }) {
      const { fontSize, lineHeight, pageMargin } = settings
      const margin = marginPixels(pageMargin)
      return h(React.Fragment, null,
        h(ReadingFontSettings, { t, settings, onChange, reader }),
        h(TypeScale, {
          label: t('fontSize'), min: 12, max: 30, step: 1, value: fontSize, display: fontSize + ' px',
          smaller: t('fontSmaller'), larger: t('fontLarger'), onChange: fontSize => onChange({ fontSize }),
        }),
        h(TypeScale, {
          label: t('lineHeight'), min: 1.2, max: 2.5, step: 0.05, value: lineHeight, display: lineHeight.toFixed(2) + '×',
          smaller: t('lineTighter'), larger: t('lineWider'), onChange: lineHeight => onChange({ lineHeight }),
        }),
        h(TypeScale, {
          label: t('pageMargins'), min: 8, max: 72, step: 2, value: margin, display: margin + ' px',
          smaller: t('marginLess'), larger: t('marginMore'), onChange: pageMargin => onChange({ pageMargin }),
        }),
        h(SpreadControl, { t, settings, onChange }))
    }

    function SpreadControl({ t, settings, onChange }) {
      return h(ReadingSegmented, {
        label: t('pageSpread'),
        value: settings.pageSpread || 'auto',
        options: [
          { value: 'auto', label: t('spreadAuto') },
          { value: 'single', label: t('spreadSingle') },
        ],
        onChange: pageSpread => onChange({ pageSpread }),
      })
    }

    function ReadingFontSettings({ t, settings, onChange, reader = false }) {
      const [module, setModule] = useState(null)
      const [catalog, setCatalog] = useState(null)
      const [styles, setStyles] = useState({ known: false, weights: [], italic: false })
      const [busy, setBusy] = useState(false)
      const [message, setMessage] = useState('')
      const mounted = useRef(false)
      useEffect(() => {
        mounted.current = true
        loadReadingFonts(transportBase()).then(async value => {
          if (!mounted.current) return
          setModule(value)
          const result = await value.getFontCatalog()
          if (mounted.current) setCatalog(result)
        }).catch(() => { if (mounted.current) setMessage('fontLoadFailed') })
        return () => { mounted.current = false }
      }, [])
      useEffect(() => {
        let cancelled = false
        setStyles({ known: false, weights: [], italic: false })
        if (module && settings.fontName) {
          module.getFontStyles(settings.fontName).then(result => { if (!cancelled) setStyles(result) })
        }
        return () => { cancelled = true }
      }, [module, catalog, settings.fontName])
      const scan = () => {
        if (!module || busy) return
        // Do not await module loading here: preserve the click's user activation.
        const request = module.scanSystemFonts()
        setBusy(true)
        setMessage('')
        request.then(result => {
          if (!mounted.current) return
          setCatalog(result)
          setMessage(result.fonts.length ? 'fontScanComplete' : 'fontScanEmpty')
        }).catch(error => {
          if (!mounted.current) return
          setMessage(error.name === 'NotAllowedError' ? 'fontAccessDenied' : error.name === 'NotSupportedError' || error.name === 'SecurityError' ? 'fontAccessUnavailable' : 'fontScanFailed')
        }).finally(() => { if (mounted.current) setBusy(false) })
      }
      const scanStatus = message || (catalog?.complete ? 'fontScanComplete' : '')
      const fonts = catalog?.fonts || []
      const selected = settings.fontName || ''
      const listed = fonts.some(font => font.family === selected)
      const weights = [...new Set([...(selected ? (settings.fontStyle === 'italic' ? styles.italicWeights : styles.normalWeights) || [] : [400, 700]), ...(settings.fontWeight ? [settings.fontWeight] : [])])].sort((a, b) => a - b)
      const row = (label, value, options, change) => h('label', { className: 'bs-setting-row' },
        h('span', { className: 'bs-setting-label' }, t(label)),
        h('select', { className: 'bs-setting-select', 'aria-label': t(label), value, onChange: event => change(event.target.value) },
          options.map(option => h('option', { key: String(option.value), value: option.value }, option.label))))
      const value = selected ? `font:${selected}` : `preset:${settings.fontFamily || 'publisher'}`
      const options = [
        { value: 'preset:publisher', label: t('fontPublisher') },
        { value: 'preset:serif', label: t('fontDefaultSerif') },
        { value: 'preset:sans', label: t('fontDefaultSans') },
        { value: 'preset:mono', label: t('fontDefaultMono') },
        ...(selected && !listed ? [{ value: `font:${selected}`, label: selected }] : []),
        ...fonts.map(font => ({ value: `font:${font.family}`, label: font.family })),
      ]
      const onSelect = value => onChange(value.startsWith('preset:')
        ? { fontName: '', fontFamily: value.slice(7), fontWeight: 0, fontStyle: 'normal' }
        : { fontName: value.slice(5), fontWeight: 0, fontStyle: 'normal' })
      const detection = h(React.Fragment, null,
        h('div', { className: 'bs-font-actions' },
          h('button', { type: 'button', className: 'bs-text-button', disabled: !module || busy, onClick: scan, 'aria-label': t('scanSystemFonts') }, busy ? t('fontScanning') : t('scanSystemFonts'))),
        scanStatus ? h('p', { className: 'bs-font-status', role: 'status' }, t(scanStatus)) : null,
        selected && catalog?.complete && !listed ? h('p', { className: 'bs-font-status', role: 'status' }, t('fontMissingHint')) : null,
      )
      const styleFields = h('div', { className: 'bs-type-styles' },
        row('fontWeight', settings.fontWeight || 0, [{ value: 0, label: t('fontWeightAuto') }, ...weights.map(weight => ({ value: weight, label: String(weight) }))], value => onChange({ fontWeight: Number(value) })),
        row('fontStyle', settings.fontStyle || 'normal', [
          { value: 'normal', label: t('fontStyleNormal') },
          ...(!selected || styles.italic || settings.fontStyle === 'italic' ? [{ value: 'italic', label: t('fontStyleItalic') }] : []),
        ], value => {
          const supported = value === 'italic' ? styles.italicWeights : styles.normalWeights
          onChange({ fontStyle: value, fontWeight: !selected || supported?.includes(settings.fontWeight) ? settings.fontWeight || 0 : 0 })
        }),
      )
      const hint = selected && !styles.known ? h('p', { className: 'bs-font-status' }, t('fontStylesHint')) : null
      if (reader) return h(FontBrowser, { t, options, value, onSelect, settings }, detection, styleFields, hint)
      return h(React.Fragment, null,
        h('div', { className: 'bs-pref-font' }, row('fontFamily', value, options, onSelect), detection),
        styleFields, hint)
    }

    function ReadingDefaults({ t, settings, onChange, readerTheme }) {
      const palette = readingPalette(readerTheme)
      const original = DEFAULT_READING_SETTINGS
      const keys = ['fontFamily', 'fontName', 'fontWeight', 'fontStyle', 'fontSize', 'lineHeight', 'pageMargin', 'pageSpread']
      const changed = keys.some(key => key === 'pageMargin'
        ? marginPixels(settings[key]) !== marginPixels(original[key])
        : settings[key] !== original[key])
      return h('div', { className: 'bs-type-panel bs-pref-reading' },
        h('div', { className: 'bs-pref-caption' },
          h('h3', null, t('defaultReadingSettings')),
          h('button', { type: 'button', className: 'bs-type-reset', disabled: !changed,
            onClick: () => onChange(Object.fromEntries(keys.map(key => [key, original[key]]))),
          }, t('resetDefaults'))),
        h('div', { className: 'bs-type-specimen', style: {
          paddingInline: 8 + marginPixels(settings.pageMargin) / 2, background: palette.bg, color: palette.fg,
        } }, h('p', { style: {
          ...readingTypographyStyle(settings), WebkitLineClamp: Math.max(1, Math.floor(84 / (settings.fontSize * settings.lineHeight))),
        } }, t('themeExcerpt'))),
        h('div', { className: 'bs-pref-group' }, h(TypographyControls, { t, settings, onChange })),
        h('p', { className: 'bs-settings-hint' }, t('defaultReadingSettingsHint')))
    }

    function ReaderSettingsPopover({ t, settings, defaults, onChange, onClose, readerTheme, setReaderTheme, children }) {
      const baseline = {}
      let modified = false
      if (settings) {
        for (const key of ['fontFamily', 'fontName', 'fontWeight', 'fontStyle', 'fontSize', 'lineHeight', 'pageMargin', 'pageSpread']) {
          baseline[key] = defaults?.[key] ?? DEFAULT_READING_SETTINGS[key]
          if (key === 'pageMargin' ? marginPixels(baseline[key]) !== marginPixels(settings[key]) : baseline[key] !== settings[key]) modified = true
        }
      }
      const heading = t('readingSettings')
      useEffect(() => {
        const dismiss = event => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          onClose()
        }
        window.addEventListener('keydown', dismiss, true)
        return () => window.removeEventListener('keydown', dismiss, true)
      }, [onClose])
      return h(
        React.Fragment,
        null,
        h('div', { className: 'bs-popover-backdrop', onClick: onClose }),
        h(
          'div',
          { className: settings ? 'bs-reader-settings bs-type-panel' : 'bs-reader-settings', role: 'dialog', 'aria-label': heading },
          h(
            'div',
            { className: 'bs-settings-head' },
            h('span', { className: 'bs-settings-title' }, heading),
            settings ? h('button', {
              type: 'button', className: 'bs-type-reset', disabled: !modified,
              onClick: () => onChange(baseline), title: t('restoreTypographyHint'),
            }, t('restoreTypography')) : null,
            h(
              'button',
              { type: 'button', className: 'bs-icon-button', onClick: onClose, title: t('dismiss'), 'aria-label': t('dismiss') },
              h(CloseIcon),
            ),
          ),
          settings ? h('div', {
            className: 'bs-type-specimen', style: { paddingInline: 6 + marginPixels(settings.pageMargin) / 2 },
          }, h('p', { style: {
            ...readingTypographyStyle(settings),
            WebkitLineClamp: Math.max(1, Math.floor(84 / (settings.fontSize * settings.lineHeight))),
          } }, t('typeSample'))) : null,
          h(settings ? 'div' : React.Fragment, settings ? { className: 'bs-type-controls' } : null,
            settings ? h(TypographyControls, { t, settings, onChange, reader: true }) : null,
            h(ThemeChoices, { t, scope: 'reader', value: readerTheme, onChange: setReaderTheme, compact: true, mini: !!settings }),
            children),
        ),
      )
    }

    // ===== [hooks] =====
    // Read-aloud state machine, the speech helpers that stay synchronous and
    // the speech controls bound to it.
    // The Host owns synthesis and caching; the browser walks the text into
    // sentences, requests one utterance at a time, and follows along by turning
    // pages and advancing chapters.
    function SpeechIcon({ size = 16 }) {
      return svgIcon(size, [
        h('path', { key: 'a', d: 'M4 9.5h3l4-3.5v12l-4-3.5H4z' }),
        h('path', { key: 'b', d: 'M15.5 8.5a4.5 4.5 0 0 1 0 7' }),
        h('path', { key: 'c', d: 'M18 6a8 8 0 0 1 0 12' }),
      ])
    }

    function PlayIcon({ size = 15 }) {
      return svgIcon(size, [h('path', { key: 'a', d: 'M8 5.5v13l10-6.5z' })])
    }

    function PauseIcon({ size = 15 }) {
      return svgIcon(size, [
        h('path', { key: 'a', d: 'M9 5v14M15 5v14' }),
      ])
    }

    // 40 ms of silence; playing it inside the click unlocks the audio element,
    // so the sentence that arrives after an async fetch can still play.
    const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAgD4AAIA+AAABAAgAZGF0YQAAAAA='
    // A stuck speech service must not leave the UI spinning forever.
    const TTS_TEST_TIMEOUT_MS = 12_000
    const TTS_SENTENCE_TIMEOUT_MS = 30_000
    const isTimeoutFailure = (failure) => failure instanceof Error && (failure.name === 'TimeoutError' || failure.name === 'AbortError')

    // Read-aloud follows the book's own language when the provider offers a
    // matching voice: declared EPUB metadata wins, otherwise a cheap script
    // count from the first chapter.
    function detectSpeechLanguage(text) {
      const value = String(text || '')
      if (value === '') return ''
      const kana = (value.match(/[\u3040-\u30ff]/g) || []).length
      const hangul = (value.match(/[\uac00-\ud7af]/g) || []).length
      const cjk = (value.match(/[\u3400-\u9fff]/g) || []).length
      const latin = (value.match(/[A-Za-z]/g) || []).length
      if (kana > 10 && kana * 4 > cjk) return 'ja'
      if (hangul > 10 && hangul * 4 > cjk) return 'ko'
      if (cjk > 0 && cjk * 5 >= latin) return 'zh'
      if (latin > 20) return 'en'
      return ''
    }

    function epubSpeechLanguage(data) {
      if (data === null || data === undefined) return ''
      const declared = String(data.language || '').trim()
      if (declared !== '') return declared
      try {
        const container = document.createElement('div')
        container.innerHTML = (data.chapters && data.chapters[0] && data.chapters[0].html) || ''
        return detectSpeechLanguage(container.innerText || container.textContent || '')
      } catch {
        return ''
      }
    }

    // A highlighter swipe painted over the sentence being read. Each band is a
    // fixed-position child of the chapter root: a wrapper element would create
    // its own stacking context and the multiply blend would stop reaching the
    // page, so the ink would no longer look like a marker over the text.
    const SPEECH_BAND_ATTR = 'data-bb-glass-band'

    function clearSpeechGlass(documentNode) {
      if (!documentNode) return
      for (const band of Array.from(documentNode.querySelectorAll(`[${SPEECH_BAND_ATTR}]`))) band.remove()
    }

    function paintSpeechGlass(documentNode, range) {
      if (!documentNode || !documentNode.documentElement || range === null) return
      clearSpeechGlass(documentNode)
      let rects = []
      try {
        rects = Array.from(range.getClientRects())
      } catch {
        rects = []
      }
      const lines = []
      for (const rect of rects) {
        if (!(rect.width > 0 && rect.height > 0)) continue
        if (rect.right <= 0 || rect.bottom <= 0) continue
        // Merge fragments that share a line so the stroke reads as one swipe.
        const same = lines.find((line) => Math.abs(line.top - rect.top) < 2 && Math.abs(line.height - rect.height) < 2)
        if (same) {
          same.left = Math.min(same.left, rect.left)
          same.right = Math.max(same.right, rect.right)
        } else {
          lines.push({ left: rect.left, right: rect.right, top: rect.top, height: rect.height })
        }
      }
      if (lines.length === 0) return
      const scheme = String(documentNode.documentElement.style.getPropertyValue('--bb-scheme') || '').trim()
      const dark = scheme === 'dark'
      // Marker ink: warm translucent yellow in light mode, a soft glow in dark
      // mode. Blend modes keep the glyph edges untouched and the words readable.
      const fill = dark ? 'rgba(255,214,64,0.28)' : 'rgba(255,214,64,0.55)'
      const blend = dark ? 'screen' : 'multiply'
      // Bands hang directly off the root so the blend reaches the page content.
      for (const line of lines) {
        const band = documentNode.createElement('span')
        band.setAttribute(SPEECH_BAND_ATTR, '')
        band.setAttribute('aria-hidden', 'true')
        band.style.cssText = [
          'position:fixed',
          'pointer-events:none',
          'z-index:2147483000',
          'border-radius:3px 5px 4px 6px',
          `left:${Math.round(line.left) - 3}px`,
          `top:${Math.round(line.top) - 1}px`,
          `width:${Math.round(line.right - line.left) + 6}px`,
          `height:${Math.round(line.height) + 2}px`,
          `background:${fill}`,
          `mix-blend-mode:${blend}`,
        ].join(';')
        documentNode.documentElement.appendChild(band)
      }
    }

    function useReadAloud({ base, t, language = '' }) {
      const [status, setStatus] = useState('idle')
      const [caption, setCaption] = useState('')
      const [error, setError] = useState('')
      const [settings, setSettings] = useState(null)
      const [providers, setProviders] = useState([])
      const [secrets, setSecrets] = useState({})
      // The local engine segment of the last capabilities answer: the shared
      // local form renders its status line from it, never from guesses.
      const [local, setLocal] = useState(null)
      const runRef = useRef(0)
      const batchRef = useRef(null)
      const indexRef = useRef(0)
      const driverRef = useRef(null)
      const audioRef = useRef(null)
      const audioCacheRef = useRef(new Map())
      const settingsRef = useRef(null)
      const settingsReadyRef = useRef(null)
      const providersRef = useRef([])
      const defaultProviderRef = useRef('')
      const languageRef = useRef(language)
      const pausedRef = useRef(false)

      useEffect(() => {
        languageRef.current = language || ''
      }, [language])

      const setLanguage = useCallback((value) => {
        languageRef.current = String(value || '')
      }, [])

      const applySettings = useCallback((next) => {
        settingsRef.current = next
        setSettings(next)
        // A different provider, voice or speed means different audio bytes.
        audioCacheRef.current.clear()
      }, [])

      useEffect(() => {
        let cancelled = false
        // Clicking read-aloud right after entering a book used to race this
        // request; synthesis now waits for the settings instead of failing.
        const task = requestJson(base, '/tts/capabilities')
          .then((payload) => {
            if (cancelled) return
            setProviders(Array.isArray(payload.providers) ? payload.providers : [])
            setSecrets(payload.secrets && typeof payload.secrets === 'object' ? payload.secrets : {})
            setLocal(localCapabilitiesOf(payload))
            providersRef.current = Array.isArray(payload.providers) ? payload.providers : []
            defaultProviderRef.current = typeof payload.defaultProvider === 'string' ? payload.defaultProvider : ''
            applySettings(payload.settings || null)
          })
          .catch(() => undefined)
        settingsReadyRef.current = task
        task.then(() => {
          if (settingsReadyRef.current === task) settingsReadyRef.current = null
        })
        return () => { cancelled = true }
      }, [base, applySettings])

      useEffect(() => () => {
        runRef.current += 1
        const audio = audioRef.current
        if (audio !== null) {
          audio.pause()
          audio.onended = null
          audio.onerror = null
        }
        audioCacheRef.current.clear()
      }, [])

      const getAudio = useCallback(() => {
        if (audioRef.current === null) audioRef.current = new Audio()
        return audioRef.current
      }, [])

      // Must run synchronously from the click: Chromium only allows later
      // programmatic playback once a gesture played something. A separate
      // element is used so its end event never confuses the sentence queue.
      const unlockRef = useRef(null)
      const unlock = useCallback(() => {
        if (unlockRef.current !== null) return
        try {
          const audio = new Audio(SILENT_WAV)
          audio.volume = 0
          const started = audio.play()
          if (started && typeof started.catch === 'function') started.catch(() => undefined)
          unlockRef.current = audio
        } catch {
          // Autoplay may still be blocked; playback errors surface in the bar.
        }
      }, [])

      // `options.cache === false` marks one-off selection audio: the in-memory
      // map is skipped and the Host is asked to leave the file out of its cache
      // (`tts-scratch/`), so a selection never evicts the book's sentences.
      const audioFor = useCallback((text, options) => {
        const cacheEnabled = !(options !== null && options !== undefined && options.cache === false)
        const pending = settingsReadyRef.current
        if (pending) {
          return Promise.resolve(pending).then(() => audioFor(text, options))
        }
        const current = settingsRef.current
        if (current === null) return Promise.reject(new Error(t('ttsNotReady')))
        const localKey = current.provider === 'local' ? JSON.stringify(current.local) : current.moss?.voice || ''
        const key = `${localKey}\u0000${current.provider}\u0000${current.voice}\u0000${current.autoVoice}\u0000${languageRef.current}\u0000${current.speed}\u0000${text}`
        const cache = audioCacheRef.current
        if (cacheEnabled) {
          const hit = cache.get(key)
          if (hit !== undefined) return hit
        }
        const promise = (async () => {
          const provider = resolveSpeechProvider(current, providersRef.current, defaultProviderRef.current)
          const providerVoices = (providersRef.current.find((item) => item.id === provider) || {}).voices || []
          const voice = resolveSpeechVoice({
            provider,
            voices: providerVoices,
            settings: current,
            language: languageRef.current,
          })
          const budget = provider === 'local'
            ? (await loadClientLib(base, 'tts-local-form')).localSynthesisTimeoutMs(current.local)
            : provider === 'moss' ? 185000 : TTS_SENTENCE_TIMEOUT_MS
          let response
          try {
            response = await fetch(resourceUrl(base, `${API_ROOT}/tts/synthesize`), {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                provider, voice, text, speed: current.speed,
                ...(provider === 'local' && languageRef.current ? { language: languageRef.current } : {}),
                ...(cacheEnabled ? {} : { cache: false }),
              }),
              signal: AbortSignal.timeout(budget),
            })
          } catch (failure) {
            if (isTimeoutFailure(failure)) throw new Error(t('ttsTimeout'))
            throw failure
          }
          if (!response.ok) {
            let message = `HTTP ${response.status}`
            try {
              const payload = await response.json()
              if (payload && typeof payload.error === 'string') message = payload.error
            } catch {
              // Keep the status line.
            }
            throw new Error(message)
          }
          const payload = await response.json()
          if (!payload || typeof payload.url !== 'string') throw new Error(t('ttsPlaybackFailed'))
          return { url: payload.url, playbackRate: provider === 'deepseek' ? current.speed : 1, temporary: payload.temporary === true }
        })()
        if (cacheEnabled) {
          cache.set(key, promise)
          const forget = () => { if (cache.get(key) === promise) cache.delete(key) }
          promise.then(result => { if (result.temporary) forget() }, forget)
        }
        return promise
      }, [base, t])

      const playUrl = useCallback(({ url, playbackRate }) => new Promise((resolve, reject) => {
        const audio = getAudio()
        let settled = false
        const finish = (error) => {
          if (settled) return
          settled = true
          audio.onended = null
          audio.onerror = null
          if (error) reject(error)
          else resolve()
        }
        audio.onended = () => finish(null)
        audio.onerror = () => finish(new Error(t('ttsPlaybackFailed')))
        audio.src = resourceUrl(base, url)
        audio.playbackRate = playbackRate
        if (pausedRef.current) return
        const started = audio.play()
        if (started && typeof started.catch === 'function') {
          started.catch((error) => finish(new Error(
            error && error.name === 'NotAllowedError' ? t('ttsPlaybackBlocked') : t('ttsPlaybackFailed'),
          )))
        }
      }), [base, getAudio, t])

      // Play one sentence queue in order. `item.cache === false` marks the
      // temporary selection queue: its audio is never reused, and a scratch URL
      // that has expired (the Host prunes scratch files after ten minutes) is
      // synthesized once more instead of surfacing a playback error.
      const playBatch = useCallback(async (batch, startIndex, continuation = false) => {
        const run = ++runRef.current
        batchRef.current = batch
        setStatus('loading')
        setError('')
        // A download can finish after the settings panel has closed. Pick up
        // the new voice at the next playback, never in the middle of a book.
        const previous = settingsRef.current
        if (!continuation && previous && providersRef.current.some(p => p.id === 'moss' && p.available)) {
          const latest = await requestJson(base, '/tts/settings', { cache: 'no-store' }).catch(() => null)
          if (runRef.current !== run) return null
          if (previous === settingsRef.current && latest?.settings &&
            (previous.provider === 'moss' || latest.settings.provider === 'moss') &&
            (previous.provider !== latest.settings.provider || previous.moss?.voice !== latest.settings.moss?.voice)) {
            applySettings(latest.settings)
          }
        }
        for (let index = startIndex; index < batch.length; index += 1) {
          if (runRef.current !== run) return null
          indexRef.current = index
          const item = batch[index]
          const policy = item !== null && typeof item === 'object' && item.cache === false ? { cache: false } : undefined
          setCaption(item.text)
          if (typeof item.enter === 'function') await item.enter()
          if (runRef.current !== run) return null
          let url
          try {
            url = await audioFor(item.text, policy)
          } catch (failure) {
            if (runRef.current !== run) return null
            setError(failure instanceof Error ? failure.message : String(failure))
            setStatus('error')
            return null
          }
          if (runRef.current !== run) return null
          const lookahead = batch[index + 1]
          if (lookahead && lookahead.cache !== false) void audioFor(lookahead.text).catch(() => undefined)
          setStatus('playing')
          try {
            await playUrl(url)
          } catch (failure) {
            if (runRef.current !== run) return null
            if (policy === undefined && !url.temporary) {
              setError(failure instanceof Error ? failure.message : String(failure))
              setStatus('error')
              return null
            }
            // An uncached scratch file may be gone (expired or cleaned): ask for
            // it once more, then give up only if that also fails.
            try {
              const retryUrl = await audioFor(item.text, policy)
              if (runRef.current !== run) return null
              await playUrl(retryUrl)
            } catch (retryFailure) {
              if (runRef.current !== run) return null
              setError(retryFailure instanceof Error ? retryFailure.message : String(retryFailure))
              setStatus('error')
              return null
            }
          }
          if (runRef.current !== run) return null
        }
        // Batch finished; the reader decides what comes next (page or chapter).
        const driver = driverRef.current
        if (driver === null) { setStatus('idle'); return run }
        setStatus('loading')
        let nextBatch
        try {
          nextBatch = await driver.advance()
        } catch (failure) {
          if (runRef.current !== run) return null
          setError(failure instanceof Error ? failure.message : String(failure))
          setStatus('error')
          return null
        }
        if (runRef.current !== run) return null
        if (nextBatch === null || nextBatch.length === 0) {
          // Keep the last sentence on screen: after the queue ends the reader
          // still needs to see where read-aloud stopped.
          setStatus('idle')
          return run
        }
        return playBatch(nextBatch, 0, true)
      }, [audioFor, playUrl, base, applySettings])

      const start = useCallback(async (driver) => {
        driverRef.current = driver
        pausedRef.current = false
        let batch
        try {
          batch = await driver.current()
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : String(failure))
          setStatus('error')
          return
        }
        if (batch === null || batch.length === 0) {
          setStatus('idle')
          return
        }
        await playBatch(batch, 0)
      }, [playBatch])

      // Select the sentence the reader is on without starting playback, so the
      // highlight and preview appear the moment read-aloud is opened. Playback
      // then continues from this selection instead of repeating the page start.
      const preview = useCallback(async (driver) => {
        if (!driver) return
        const run = ++runRef.current
        driverRef.current = driver
        pausedRef.current = false
        let batch
        try {
          batch = await driver.current()
        } catch {
          return
        }
        if (runRef.current !== run) return
        if (batch === null || batch.length === 0) return
        batchRef.current = batch
        indexRef.current = 0
        setError('')
        setCaption(batch[0].text)
        setStatus('stopped')
        const item = batch[0]
        // Preview must not scroll or turn a page; readers only paint a sentence
        // that is already on screen.
        if (typeof item.preview === 'function') {
          try {
            await item.preview()
          } catch {
            // A preview that cannot paint still leaves the caption in place.
          }
        }
      }, [])

      // Read an explicit text (a selection) without following the page: the
      // queue is a plain sentence list, so the reader keeps its position while
      // the selection is spoken. Selection audio is never cached. When a
      // read-aloud driver is active, playback then resumes at the chapter
      // sentence that contains the selection's last sentence — that sentence is
      // deliberately read once more.
      const speakText = useCallback(async (text) => {
        const value = String(text || '').trim()
        if (value === '') return
        let module
        let selection
        try {
          ;[module, selection] = await Promise.all([
            loadTtsSentences(base),
            clientLib('selection-speech') !== null ? clientLib('selection-speech') : loadClientLib(base, 'selection-speech'),
          ])
        } catch {
          return
        }
        const sentences = selection.splitSelectionSentences(value, module.splitSentences)
        if (sentences.length === 0) return
        const resumeDriver = driverRef.current
        driverRef.current = null
        unlock()
        const run = await playBatch(sentences.map((sentence) => ({ text: sentence, cache: false })), 0)
        // A stop, an error or a newer utterance during the selection keeps the
        // driver off; only a naturally finished selection resumes the book.
        if (run === null || runRef.current !== run || resumeDriver === null) return
        let batch
        try {
          batch = await resumeDriver.current()
        } catch {
          return
        }
        if (runRef.current !== run || !Array.isArray(batch) || batch.length === 0) return
        driverRef.current = resumeDriver
        const start = Math.max(0, selection.resumeIndexFor(batch, selection.lastSelectionSentence(sentences)))
        await playBatch(batch, start)
      }, [base, playBatch, unlock])

      const toggle = useCallback(() => {
        if (status === 'playing') {
          const audio = audioRef.current
          if (audio !== null) audio.pause()
          pausedRef.current = true
          setStatus('paused')
          return
        }
        if (status === 'paused') {
          const audio = audioRef.current
          pausedRef.current = false
          setStatus('playing')
          if (audio !== null) {
            const started = audio.play()
            if (started && typeof started.catch === 'function') started.catch(() => undefined)
          }
          return
        }
        if (status === 'error') {
          // A playback failure is recoverable: retry the same utterance.
          unlock()
          const batch = batchRef.current
          if (batch !== null) void playBatch(batch, Math.max(0, indexRef.current))
          return
        }
        if (status === 'stopped') {
          // Sentence switching leaves the queue armed at indexRef; play resumes
          // there instead of restarting from the page top.
          unlock()
          const batch = batchRef.current
          if (batch !== null) {
            void playBatch(batch, Math.max(0, indexRef.current))
            return
          }
        }
        if (status === 'loading') return
        // idle: restart from the reader's current position.
        void start(driverRef.current && driverRef.current.restart ? driverRef.current.restart() : driverRef.current)
      }, [status, start])

      const stop = useCallback(() => {
        runRef.current += 1
        pausedRef.current = false
        const audio = audioRef.current
        if (audio !== null) {
          audio.pause()
          audio.onended = null
          audio.onerror = null
        }
        batchRef.current = null
        indexRef.current = 0
        driverRef.current = null
        setStatus('idle')
        // The caption deliberately survives: "stopped" still shows what was
        // being read, which is the only reliable position cue in paged mode.
      }, [])

      const clearCaption = useCallback(() => {
        setCaption('')
      }, [])

      // Moving by hand only moves the highlight: the audio stays quiet until the
      // reader presses play again. Automatic advance still goes through
      // playBatch, so continuous reading is unaffected.
      const step = useCallback((delta) => {
        const batch = batchRef.current
        if (batch === null) return
        const target = Math.max(0, Math.min(batch.length - 1, indexRef.current + delta))
        if (target === indexRef.current) return
        runRef.current += 1
        pausedRef.current = false
        const audio = audioRef.current
        if (audio !== null) audio.pause()
        indexRef.current = target
        setError('')
        setCaption(batch[target].text)
        setStatus('stopped')
        const item = batch[target]
        if (typeof item.enter === 'function') void Promise.resolve(item.enter()).catch(() => undefined)
      }, [])

      const activeVoiceLabel = (() => {
        if (settings === null) return ''
        const provider = resolveSpeechProvider(settings, providers, '')
        const list = (providers.find((item) => item.id === provider) || {}).voices || []
        const id = resolveSpeechVoice({ provider, voices: list, settings, language })
        const found = list.find((voice) => voice.id === id)
        if (found) return `${found.name || found.id} · ${speechLanguageName(found.lang)}`
        return id
      })()

      const saveSettings = useCallback(async (patch, secretPatch) => {
        const body = { settings: patch }
        if (secretPatch && Object.keys(secretPatch).length > 0) body.secrets = secretPatch
        const payload = await requestJson(base, '/tts/settings', {
          method: 'PUT',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        })
        if (payload && payload.settings) applySettings(payload.settings)
        return payload
      }, [base, applySettings])

      const refresh = useCallback(async () => {
        try {
          const payload = await requestJson(base, '/tts/capabilities')
          setProviders(Array.isArray(payload.providers) ? payload.providers : [])
          setSecrets(payload.secrets && typeof payload.secrets === 'object' ? payload.secrets : {})
          setLocal(localCapabilitiesOf(payload))
          applySettings(payload.settings || settingsRef.current)
          return payload
        } catch {
          // Keep the previous list when the service is briefly unavailable.
        }
      }, [applySettings])

      return {
        status, caption, error, settings, providers, secrets, local,
        activeVoiceLabel, unlock, setLanguage, start, preview, speakText, toggle, stop, clearCaption, prev: () => step(-1), next: () => step(1),
        saveSettings, refresh, applySettings,
        running: status === 'playing' || status === 'paused' || status === 'loading',
      }
    }

    // ----- [ui:speech] -----
    // Provider presets, voice picker, TTS settings fields and the caption bar.

    // Shared read-aloud settings fields: the in-reader panel and the shelf
    // settings window render the same controls from the same draft shape.
    const OPENAI_TTS_PRESETS = [
      { id: 'siliconflow', label: '硅基流动', baseUrl: 'https://api.siliconflow.cn/v1', model: 'FunAudioLLM/CosyVoice2-0.5B', voice: 'anna', format: 'mp3' },
      { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'tts-1', voice: 'alloy', format: 'mp3' },
    ]

    function speechLanguageCode(value) {
      return String(value || '').trim().toLowerCase().replace(/_/g, '-')
    }

    function speechLanguageName(code) {
      const value = String(code || '').trim()
      if (value === '') return '全部语言'
      if (value === '*') return '通用'
      try {
        return new Intl.DisplayNames([navigator.language || 'zh-CN'], { type: 'language' }).of(value.replace(/_/g, '-')) || value
      } catch {
        return value
      }
    }

    // Language-aware voice choice used by playback and by the settings preview.
    function pickVoiceForLanguage(voices, language) {
      if (!Array.isArray(voices) || voices.length === 0) return ''
      const target = speechLanguageCode(language)
      if (target === '') return ''
      const exact = voices.find((voice) => speechLanguageCode(voice.lang) === target)
      if (exact) return exact.id
      const family = target.split('-')[0]
      const sameFamily = voices.find((voice) => speechLanguageCode(voice.lang).split('-')[0] === family)
      if (sameFamily) return sameFamily.id
      if (family === 'zh') {
        const chinese = voices.find((voice) => speechLanguageCode(voice.lang).startsWith('zh'))
        if (chinese) return chinese.id
      }
      return ''
    }

    function resolveSpeechProvider(settings, providers, defaultProvider) {
      if (!settings) return 'macos'
      const entry = (providers || []).find((item) => item.id === settings.provider)
      if (entry && entry.available !== false) return settings.provider
      if (typeof defaultProvider === 'string' && defaultProvider !== '') return defaultProvider
      const fallback = (providers || []).find((item) => item.available !== false)
      return fallback ? fallback.id : settings.provider
    }

    function resolveSpeechVoice({ provider, voices, settings, language }) {
      if (!settings) return ''
      if (provider === 'deepseek') return settings.deepseek && settings.deepseek.voice ? settings.deepseek.voice : 'stella'
      if (provider === 'openai') return settings.openai && settings.openai.voice ? settings.openai.voice : ''
      if (provider === 'moss') return settings.moss?.voice || 'Lingyu'
      if (provider === 'local') return settings.local && settings.local.voice ? settings.local.voice : ''
      if (!settings.autoVoice) {
        if (settings.voice) return settings.voice
        if (provider === 'edge' && settings.edge && settings.edge.voice) return settings.edge.voice
        return ''
      }
      const picked = pickVoiceForLanguage(voices, language)
      if (picked !== '') return picked
      if (settings.voice) return settings.voice
      if (provider === 'edge' && settings.edge && settings.edge.voice) return settings.edge.voice
      const list = Array.isArray(voices) ? voices : []
      return list.length > 0 ? list[0].id : ''
    }

    function VoiceSelect({ t, provider, voices, value, defaultVoice, onChange, disabled = false }) {
      const [language, setLanguage] = useState('')
      const languages = [...new Set((voices || []).map((voice) => speechLanguageCode(voice.lang)).filter((code) => code !== ''))].sort()
      const visible = languages.length === 0
        ? (voices || [])
        : (voices || []).filter((voice) => language === '' || speechLanguageCode(voice.lang) === language)
      const ordered = visible.slice().sort((left, right) => {
        const leftLang = speechLanguageCode(left.lang)
        const rightLang = speechLanguageCode(right.lang)
        if (leftLang !== rightLang) return leftLang < rightLang ? -1 : 1
        return String(left.name || left.id) < String(right.name || right.id) ? -1 : 1
      })
      const fallback = defaultVoice || (ordered.length > 0 ? ordered[0].id : value)
      // Empty value means "follow the book language", so it must survive even
      // when the filtered list would otherwise fall back to its first voice.
      const current = value === '' ? '' : ordered.some((voice) => voice.id === value) ? value : fallback
      const describe = (voice) => `${voice.name || voice.id} · ${speechLanguageName(voice.lang)}`
      return h(
        React.Fragment,
        null,
        languages.length > 1
          ? h(
              'label',
              { className: 'bs-tts-field' },
              h('span', null, t('ttsLanguage')),
              h('select', {
                className: 'bs-tts-select',
                value: language,
                'aria-label': 'ttsLanguage', disabled,
                onChange: (event) => setLanguage(event.target.value),
              }, [h('option', { key: 'all', value: '' }, t('ttsAllLanguages'))].concat(
                languages.map((code) => h('option', { key: code, value: code }, speechLanguageName(code))),
              )),
            )
          : null,
        h(
          'label',
          { className: 'bs-tts-field' },
          h('span', null, t('ttsVoice')),
          h('select', {
            className: 'bs-tts-select',
            value: current,
            'aria-label': 'ttsVoice', disabled,
            onChange: (event) => onChange(event.target.value),
          }, [
            h('option', { key: 'auto', value: '' }, t('ttsVoiceAuto')),
          ].concat(ordered.length === 0
            ? [h('option', { key: 'loading', value: '__none__', disabled: true }, t('ttsVoicesLoading'))]
            : ordered.map((voice) => h('option', { key: voice.id, value: voice.id }, describe(voice))))),
        ),
      )
    }

    // The local engine section: preset, endpoint trio, optional voice list and
    // the clone-only reference pair. Every fact and every user-facing key comes
    // from assets/lib/tts-local-form.mjs, so the Plugins page added in a later
    // wave renders the same form instead of a second copy.
    function LocalTtsFields({ t, lib, draft, onChange, capabilities = null, probing = false, client = null, dirty = false, savedLocal = null }) {
      const voiceRequest = useRef(0)
      const [applied, setApplied] = useState(null)
      const [voices, setVoices] = useState({ status: 'idle', list: [] })
      if (lib === null) {
        // The shared module is still importing (or failed). The provider choice
        // still saves; the fields appear on the next render instead of throwing.
        return h(
          React.Fragment,
          null,
          h('p', { className: 'bs-settings-hint' }, t('localStartHint')),
          h('p', { className: 'bs-settings-hint' }, t('ttsLoading')),
        )
      }
      const form = lib.readLocalForm(draft.local)
      // GET /tts/voices reads the saved local segment, never the draft, so a
      // refresh can only list the stored endpoint and preset. While either one
      // is typed but unsaved the answer would belong to a different engine, so
      // the button waits for a save instead of listing the wrong voices.
      const savedForm = savedLocal === null ? null : lib.readLocalForm(savedLocal)
      const endpointDirty = savedForm !== null && (savedForm.baseUrl !== form.baseUrl || savedForm.preset !== form.preset || savedForm.model !== form.model)
      const preset = lib.presetFor(form.preset)
      const facts = lib.presetFacts(form)
      const visible = lib.visibleLocalFields(form)
      const clones = facts.supports.clone && visible.includes('refAudio')
      // No capabilities means "nothing proven yet": describeLocalStatus() then
      // reports the unconfigured state instead of inventing reachability.
      const changed = savedForm && JSON.stringify(savedForm) !== JSON.stringify(form)
      const status = changed
        ? { kind: 'unsaved', labelKey: 'localStatusUnsaved' }
        : lib.describeLocalStatus(capabilities === null ? {} : { capabilities, settings: form })
      const capsVoiceList = capabilities !== null && typeof capabilities.voicesEndpoint === 'boolean'
        ? capabilities.voicesEndpoint
        : undefined
      // The saved capabilities are the authority for "the engine has a voice
      // list"; the draft preset says what the form is editing, so both must agree.
      const voicesAvailable = facts.voicesEndpoint && capsVoiceList !== false
      const resetVoices = () => {
        voiceRequest.current++
        setVoices({ status: 'idle', list: [] })
      }
      const update = (field, value) => {
        if (field === 'baseUrl' || field === 'model') resetVoices()
        setApplied(null)
        onChange({ ...draft, local: { ...form, [field]: value } })
      }
      const choosePreset = (id) => {
        const result = lib.applyPreset(form, id)
        setApplied(result.filled.length > 0 ? result : null)
        resetVoices()
        onChange({ ...draft, local: result.form })
      }
      const refreshVoices = async () => {
        if (client === null) return
        setVoices((current) => ({ status: 'loading', list: current.list }))
        // refreshVoices() takes no form: the Host lists the saved endpoint, and
        // endpointDirty keeps the button off while the draft differs from it.
        const request = ++voiceRequest.current
        const result = await client.refreshVoices()
        if (request !== voiceRequest.current) return
        // The Host answers `source: 'default'` when the engine is down and does
        // not fail then; only a real failure asks the user to type a voice.
        setVoices(result.ok && result.source === 'endpoint'
          ? { status: 'ready', list: result.voices }
          : { status: result.ok ? 'empty' : 'failed', list: [] })
      }
      const voiceHint = voices.status === 'loading' ? t('localVoicesLoading')
        : voices.status === 'failed' ? t('localVoicesFailed')
          : voices.status === 'empty' ? t('localVoicesEmpty')
            : ''
      return h(
        React.Fragment,
        null,
        h(
          'div',
          { className: `bs-local-status bs-local-status-${status.kind}`, role: 'status', 'data-kind': status.kind },
          h('span', { className: 'bs-local-status-label' }, t(status.labelKey)),
          status.lastSuccessAt === undefined ? null : h('span', { className: 'bs-local-status-time' },
            t('localStatusLastSuccess', { time: new Date(status.lastSuccessAt).toLocaleString() })),
          probing ? h('span', { className: 'bs-local-status-checking' }, t('localStatusChecking')) : null,
          status.hintKey && status.kind !== 'ready' && h('p', { className: 'bs-settings-hint' }, t(status.hintKey)),
          h('p', { className: 'bs-settings-hint' }, t('localColdStartHint')),
        ),
        h(
          'label',
          { className: 'bs-tts-field' },
          h('span', null, t('localPreset')),
          h('select', {
            className: 'bs-tts-select',
            'aria-label': 'ttsLocalPreset',
            value: form.preset,
            onChange: (event) => choosePreset(event.target.value),
          }, lib.PRESETS.map((item) => h('option', { key: item.id, value: item.id }, t(item.labelKey)))),
        ),
        h('p', { className: 'bs-settings-hint' }, t('localPresetFillHint')),
        applied === null ? null : h('p', { className: 'bs-settings-hint' },
          t('localPresetApplied', { name: t(lib.presetLabelKey(applied.presetId) || 'localPresetCustom') })),
        h(
          'label',
          { className: 'bs-tts-field' },
          h('span', null, t('localEndpoint')),
          h('input', {
            type: 'url',
            className: 'bs-tts-input',
            'aria-label': 'ttsLocalBaseUrl',
            value: form.baseUrl,
            placeholder: preset.baseUrl || t('localEndpointHint'),
            onChange: (event) => update('baseUrl', event.target.value),
          }),
        ),
        h('p', { className: 'bs-settings-hint' }, t('localEndpointHint')),
        h(
          'label',
          { className: 'bs-tts-field' },
          h('span', null, t('localModel')),
          h('input', {
            type: 'text',
            className: 'bs-tts-input',
            'aria-label': 'ttsLocalModel',
            value: form.model,
            placeholder: preset.model,
            onChange: (event) => update('model', event.target.value),
          }),
        ),
        visible.includes('voice') && h(
          'div',
          { className: 'bs-tts-field' },
          h('span', null, t('localVoice')),
          h(
            'div',
            { className: 'bs-local-voice' },
            h('input', {
              type: 'text',
              className: 'bs-tts-input',
              'aria-label': 'ttsLocalVoice',
              value: form.voice,
              placeholder: preset.voice || t('localVoiceFree'),
              onChange: (event) => update('voice', event.target.value),
            }),
            voicesAvailable
              ? h('button', {
                  type: 'button',
                  className: 'bs-button',
                  onClick: () => { void refreshVoices() },
                  disabled: endpointDirty || voices.status === 'loading',
                }, t('localRefreshVoices'))
              : null,
          ),
          voices.status === 'ready'
            ? h('select', {
                className: 'bs-tts-select',
                'aria-label': 'ttsLocalVoiceList',
                value: voices.list.some((voice) => voice.id === form.voice) ? form.voice : '',
                onChange: (event) => update('voice', event.target.value),
              }, [h('option', { key: 'free', value: '' }, t('localVoiceFree'))].concat(
                voices.list.map((voice) => h('option', { key: voice.id, value: voice.id },
                  voice.label !== '' && voice.label !== voice.id ? `${voice.id} · ${voice.label}` : voice.id)),
              ))
            : null,
          voiceHint === '' ? null : h('span', { className: 'bs-settings-hint bs-local-voice-hint' }, voiceHint),
        ),
        h(
          'label',
          { className: 'bs-tts-field' },
          h('span', null, t('localFormat')),
          h('select', {
            className: 'bs-tts-select',
            'aria-label': 'ttsLocalFormat',
            value: form.format,
            onChange: (event) => update('format', event.target.value),
          }, lib.LOCAL_FORMATS.map((value) => h('option', { key: value, value }, value.toUpperCase()))),
        ),
        visible.includes('language') && h('details', {
          className: 'bs-voice-options', key: form.preset, open: preset.id === 'vllm-omni-qwen3-base',
        },
          h('summary', null, t('voiceOptions'), h(ChevronRightIcon, { size: 15 })),
        clones
          ? h(
              React.Fragment,
              null,
              h(
                'label',
                { className: 'bs-tts-field' },
                h('span', null, t('localRefAudio')),
                h('input', {
                  type: 'text',
                  className: 'bs-tts-input',
                  'aria-label': 'ttsLocalRefAudio',
                  value: form.refAudio,
                  placeholder: '/voices/reference.wav',
                  onChange: (event) => update('refAudio', event.target.value),
                }),
              ),
              // The reference audio lives on the engine machine: the copy has to
              // say so, because a browser file picker would be a lie here.
              h('p', { className: 'bs-settings-hint' }, t(preset.id === 'vllm-omni-qwen3-base' ? 'localBaseAudioHint' : 'localRefAudioHint')),
              h(
                'label',
                { className: 'bs-tts-field' },
                h('span', null, t('localRefText')),
                h('input', {
                  type: 'text',
                  className: 'bs-tts-input',
                  'aria-label': 'ttsLocalRefText',
                  value: form.refText,
                  onChange: (event) => update('refText', event.target.value),
                }),
              ),
              h('p', { className: 'bs-settings-hint' }, t('localRefTextHint')),
            )
          : null,
        h(
          'label',
          { className: 'bs-tts-field' },
          h('span', null, t('localLanguage')),
          h('input', {
            type: 'text',
            className: 'bs-tts-input',
            'aria-label': 'ttsLocalLanguage',
            value: form.language,
            placeholder: 'zh-CN',
            onChange: (event) => update('language', event.target.value),
          }),
        ),
        h('p', { className: 'bs-settings-hint' }, t('localLanguageHint'))),
        dirty ? h('p', { className: 'bs-settings-hint' }, t('localTestNeedsSave')) : null,
      )
    }

    const MOSS_CSS = `
.bs-moss{display:grid;flex:1 1 100%;gap:10px;min-width:0;padding:13px 0;font-size:13px;color:var(--dsw-alias-label-primary)}
.bs-moss-head,.bs-moss-line,.bs-moss-actions{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px}
.bs-moss-head strong{font-size:14px;font-weight:600}
.bs-moss small{color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.55;overflow-wrap:anywhere}
.bs-moss-line select{flex:0 1 62%;min-width:0;max-width:100%;margin:0;padding:6px 8px;font:inherit;color:inherit;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1)}
.bs-moss-actions{justify-content:flex-start}
.bs-moss button{display:inline-flex;align-items:center;justify-content:center;gap:5px;padding:6px 11px;line-height:1.5;font-size:12.5px;font-weight:500;border-radius:9px;cursor:pointer;border:1px solid var(--dsw-alias-border-l1);background:transparent;color:inherit}
.bs-moss button:disabled{opacity:.55;cursor:default}
.bs-moss .bs-moss-primary{color:var(--dsw-alias-label-primary-foreground,#fff);background:var(--dsw-alias-brand-primary);border-color:transparent}
.bs-moss button:not(:disabled):hover{filter:brightness(.92)}
.bs-moss .bs-moss-remove{border:none;color:var(--dsw-alias-label-secondary);margin-left:auto}
.bs-moss [role=alert]{color:var(--dsw-alias-state-error-primary)}
.bs-moss progress{display:block;width:100%;height:7px;accent-color:var(--dsw-alias-brand-primary)}
.bs-moss-shortcut{display:flex;align-items:center;min-height:44px;width:100%;gap:6px;padding:6px 0;border:0;border-top:1px solid var(--dsw-alias-border-l1);background:none;color:inherit;font:inherit;cursor:pointer}
.bs-moss-shortcut span{margin-left:auto;color:var(--dsw-alias-label-secondary)}
.bs-moss-shortcut:hover span{color:var(--dsw-alias-brand-primary)}
.bs-cfg .bs-moss{padding:14px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1)}
.bs-moss-advanced>summary{cursor:pointer;font-size:13px;font-weight:500;padding:10px 0}
.bs-moss-advanced[open]>div{display:grid;gap:12px;min-width:0}
`

    function speechProviderLabel(t, item) {
      const key = { macos: 'voiceMac', windows: 'voiceWindows', moss: 'voiceMoss', edge: 'voiceEdge',
        deepseek: 'voiceDeepSeek', openai: 'voiceOpenAI', local: 'voiceServer' }[item.id]
      return key ? t(key) : item.label
    }

    function MossPanel({ t, base, provider, initialVoice, onVoice, onRefresh, standalone = false }) {
      const [state, setState] = useState(null)
      const [source, setSource] = useState('modelscope')
      const [voice, setVoice] = useState(initialVoice || 'Lingyu')
      const [busy, setBusy] = useState(false)
      const [problem, setProblem] = useState('')
      const [confirm, setConfirm] = useState(false)
      const [playing, setPlaying] = useState(false)
      const audio = useRef(null)
      const actions = useRef(null)
      const current = useRef(null)
      const phase = state?.phase
      const ready = phase === 'ready'
      const pending = phase === 'downloading' || phase === 'checking' || phase === 'removing'
      const stop = () => {
        audio.current?.pause()
        audio.current = null
        setPlaying(false)
      }
      const apply = next => {
        const old = current.current
        current.current = next
        setState(next)
        if (!old || next.phase === 'downloading') setSource(next.source)
        if (next.phase === 'downloading' || next.phase === 'checking' || (!old && next.phase === 'paused')) {
          setVoice(next.voice)
          if (old?.voice !== next.voice) onVoice?.(next.voice)
        }
        if ((next.phase === 'ready') !== Boolean(provider.configured) || (old && next.active !== old.active)) {
          onRefresh().catch(() => setProblem(t('mossStatusError')))
        }
      }
      actions.current = apply
      useEffect(() => {
        let disposed = false
        let timer
        const poll = async () => {
          try {
            const next = await requestJson(base, '/tts/moss', { cache: 'no-store' })
            if (disposed) return
            actions.current(next)
            setProblem('')
            if (['downloading', 'checking', 'removing'].includes(next.phase)) timer = setTimeout(poll, 1000)
          } catch {
            if (!disposed) {
              setProblem(t('mossStatusError'))
              timer = setTimeout(poll, 4000)
            }
          }
        }
        if (!busy) void poll()
        return () => { disposed = true; clearTimeout(timer) }
      }, [base, busy])
      useEffect(() => () => { audio.current?.pause(); audio.current = null }, [])
      const act = async action => {
        if (busy) return
        stop()
        setBusy(true)
        setProblem('')
        setConfirm(false)
        try {
          if (action === 'enable') {
            await requestJson(base, '/tts/settings', {
              method: 'PUT', headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ settings: { provider: 'moss', moss: { voice } } }),
            })
            await onRefresh()
          } else {
            apply(await requestJson(base, '/tts/moss', {
              method: 'POST', headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ action, source, voice }),
            }))
          }
        } catch (error) {
          setProblem(error.message)
        } finally {
          setBusy(false)
        }
      }
      const preview = async () => {
        if (audio.current) return stop()
        const el = new Audio()
        audio.current = el
        setProblem('')
        setPlaying(true)
        try {
          const response = await requestJson(base, '/tts/synthesize', {
            method: 'POST', headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ provider: 'moss', voice, text: t('mossSample'), speed: 1, cache: false }),
            signal: AbortSignal.timeout(180000),
          })
          if (el !== audio.current) return
          el.src = resourceUrl(base, response.url)
          el.onended = stop
          el.onerror = () => { if (el === audio.current) { stop(); setProblem(t('ttsPlaybackFailed')) } }
          await el.play()
        } catch (error) {
          if (el === audio.current) { stop(); setProblem(error.message) }
        }
      }
      const select = (label, value, onSelect, items) => h('label', { className: 'bs-moss-line', key: label },
        h('span', null, t(label)), h('select', { 'aria-label': t(label), value, disabled: pending || busy,
          onChange: e => onSelect(e.target.value) },
        items.map(item => h('option', { key: item.id, value: item.id }, item.label))))
      const button = (label, click, className) => h('button', { type: 'button', onClick: click, disabled: busy, className }, t(label))
      const percent = Math.floor(100 * state?.bytes / (state?.total || 1))
      return h('section', { className: 'bs-moss', 'data-phase': phase || 'loading', 'aria-label': t('voiceMoss') },
        h('div', { className: 'bs-moss-head' }, h('strong', null, t(standalone ? 'voiceMoss' : 'offlineModel')),
          h('small', null, ready ? t(state.active ? 'mossEnabled' : 'mossInstalled') : t('mossSize'))),
        !ready && select('mossSource', source, setSource, [
          { id: 'modelscope', label: 'ModelScope' }, { id: 'huggingface', label: 'Hugging Face' },
        ]),
        select('ttsVoice', voice, id => { stop(); setVoice(id); onVoice?.(id) },
          provider.voices.map(v => ({ ...v, label: t('moss' + v.id) }))),
        ((pending && phase !== 'removing') || phase === 'paused') && h('div', { role: 'status' },
          h('div', { className: 'bs-moss-line' },
            h('small', null, t(phase === 'checking' ? 'mossChecking' : phase === 'paused' ? 'mossPaused' : 'mossDownloading')),
            h('small', null, `${percent}% · ${Math.round(state.bytes / 1e6)} / ${Math.round(state.total / 1e6)} MB`)),
          h('progress', { max: 100, value: percent })),
        (problem || state?.failure) && h('div', { role: 'alert' }, problem || t(
          state.failure === 'space' ? 'mossFull' : state.failure === 'runtime' ? 'mossRuntime' : 'mossNetwork')),
        confirm ? h('div', { className: 'bs-moss-actions' },
          h('small', null, t('mossRemoveHint')), button('cancel', () => setConfirm(false)), button('mossRemove', () => act('remove')))
          : state && h('div', { className: 'bs-moss-actions' },
            ready && button(playing ? 'mossStop' : 'mossListen', preview, 'bs-moss-primary'),
            ready && standalone && (!state.active || voice !== initialVoice) && button('mossEnable', () => act('enable')),
            !ready && !pending && button(phase === 'paused' ? 'mossResume' : phase === 'failed' ? 'mossRetry' : 'mossInstall',
              () => act('install'), 'bs-moss-primary'),
            phase === 'downloading' && button('mossPause', () => act('pause')),
            !pending && phase !== 'idle' && button('mossRemove', () => setConfirm(true), 'bs-moss-remove')),
      )
    }

    function speechProviderOptions(providers, t) {
      const groups = [
        ['voiceDevice', ['macos', 'windows', 'moss']],
        ['voiceOnline', ['edge', 'deepseek']],
        ['voiceAdvanced', ['local', 'openai']],
      ]
      return groups.map(([group, ids]) => {
        const items = providers.filter(item => ids.includes(item.id))
        return items.length ? h('optgroup', { label: t(group), key: group },
          items.map(item => h('option', {
            key: item.id, value: item.id, disabled: item.available === false,
          }, speechProviderLabel(t, item)))) : null
      })
    }

    function speechSpeedOptions(speed) {
      return [...new Set([0.75, 1, 1.25, 1.5, 2, speed])].sort((a, b) => a - b)
        .map(value => h('option', { key: value, value: String(value) }, `${value}×`))
    }

    function TtsConfigFields({ t, base, manageOffline = false, onMossRefresh, providers, secrets, draft, onChange, localLib = null, localCaps = null, localProbing = false, localClient = null, localDirty = false, localSaved = null }) {
      const provider = providers.find((item) => item.id === draft.provider)
      const voices = provider ? provider.voices || [] : []
      const moss = providers.find(item => item.id === 'moss' && item.available)
      return h(
        React.Fragment,
        null,
        h(
          'label',
          { className: 'bs-tts-field' },
          h('span', null, t('ttsProvider')),
          h('select', {
            className: 'bs-tts-select',
            value: draft.provider,
            'aria-label': 'ttsProvider',
            onChange: (event) => {
              const id = event.target.value
              const next = { ...draft, provider: id }
              const providerVoices = providers.find((item) => item.id === id)?.voices || []
              if ((id === 'macos' || id === 'windows') && !next.autoVoice && providerVoices.length > 0 && !providerVoices.some((voice) => voice.id === next.voice)) {
                next.voice = providerVoices[0].id
              }
              if (id === 'edge' && !next.autoVoice && providerVoices.length > 0 && !providerVoices.some((voice) => voice.id === next.edge.voice)) {
                next.edge = { ...next.edge, voice: providerVoices[0].id }
              }
              onChange(next)
            },
          }, speechProviderOptions(providers, t)),
        ),
        moss && h('style', null, MOSS_CSS),
        moss && draft.provider === 'moss' && h(MossPanel, {
          base, t, provider: moss, initialVoice: draft.moss.voice, onRefresh: onMossRefresh,
          onVoice: voice => onChange({ ...draft, moss: { voice } }),
        }),
        draft.provider === 'local' && h('p', { className: 'bs-settings-hint' }, t('localSectionHint')),
        (draft.provider === 'macos' || draft.provider === 'windows')
          ? h(VoiceSelect, {
              t,
              provider: draft.provider,
              voices,
              value: draft.autoVoice ? '' : draft.voice,
              defaultVoice: voices.length > 0 ? voices[0].id : '',
              onChange: (value) => onChange({ ...draft, voice: value, autoVoice: value === '' }),
            })
          : null,
        draft.provider === 'edge'
          ? h(
              React.Fragment,
              null,
              h(VoiceSelect, {
                t,
                provider: 'edge',
                voices,
                value: draft.autoVoice ? '' : draft.edge.voice,
                defaultVoice: voices.length > 0 ? voices[0].id : '',
                onChange: (value) => onChange({ ...draft, edge: { ...draft.edge, voice: value }, autoVoice: value === '' }),
              }),
              h('p', { className: 'bs-settings-hint' }, t('ttsEdgeNote')),
            )
          : null,
        draft.provider === 'deepseek'
          ? h(
              React.Fragment,
              null,
              h(
                'label',
                { className: 'bs-tts-field' },
                h('span', null, t('ttsVoice')),
                h('select', {
                  className: 'bs-tts-select',
                  value: draft.deepseek.voice,
                  onChange: (event) => onChange({ ...draft, deepseek: { ...draft.deepseek, voice: event.target.value } }),
                }, (providers.find((item) => item.id === 'deepseek')?.voices || []).map((voice) => h('option', { key: voice.id, value: voice.id }, voice.label))),
              ),
              h(
                'label',
                { className: 'bs-tts-field' },
                h('span', null, secrets.deepseek ? t('ttsKeySet') : t('ttsKeyLabel')),
                h('input', {
                  type: 'password', className: 'bs-tts-input', value: draft.deepseekKey,
                  placeholder: secrets.deepseek ? '••••••••' : 'sk-…',
                  onChange: (event) => onChange({ ...draft, deepseekKey: event.target.value }),
                }),
              ),
            )
          : null,
        draft.provider === 'openai'
          ? h(
              React.Fragment,
              null,
              h(
                'label',
                { className: 'bs-tts-field' },
                h('span', null, t('ttsPreset')),
                h('select', {
                  className: 'bs-tts-select',
                  value: '',
                  'aria-label': 'ttsPreset',
                  onChange: (event) => {
                    const preset = OPENAI_TTS_PRESETS.find((item) => item.id === event.target.value)
                    if (!preset) return
                    onChange({
                      ...draft,
                      voice: preset.voice,
                      openai: { ...draft.openai, baseUrl: preset.baseUrl, model: preset.model, voice: preset.voice, format: preset.format },
                    })
                  },
                }, [h('option', { key: 'none', value: '' }, t('ttsPresetChoose'))].concat(
                  OPENAI_TTS_PRESETS.map((preset) => h('option', { key: preset.id, value: preset.id }, preset.label)),
                )),
              ),
              h(
                'label',
                { className: 'bs-tts-field' },
                h('span', null, t('ttsBaseUrl')),
                h('input', {
                  type: 'url', className: 'bs-tts-input', value: draft.openai.baseUrl,
                  placeholder: t('localEndpointHint'),
                  onChange: (event) => onChange({ ...draft, openai: { ...draft.openai, baseUrl: event.target.value } }),
                }),
              ),
              h(
                'label',
                { className: 'bs-tts-field' },
                h('span', null, t('ttsModel')),
                h('input', {
                  type: 'text', className: 'bs-tts-input', value: draft.openai.model,
                  onChange: (event) => onChange({ ...draft, openai: { ...draft.openai, model: event.target.value } }),
                }),
              ),
              h(
                'label',
                { className: 'bs-tts-field' },
                h('span', null, t('ttsVoice')),
                h('input', {
                  type: 'text', className: 'bs-tts-input', value: draft.openai.voice,
                  onChange: (event) => onChange({ ...draft, openai: { ...draft.openai, voice: event.target.value } }),
                }),
              ),
              h(
                'label',
                { className: 'bs-tts-field' },
                h('span', null, secrets.openai ? t('ttsKeySet') : t('ttsKeyLabel')),
                h('input', {
                  type: 'password', className: 'bs-tts-input', value: draft.openaiKey,
                  placeholder: secrets.openai ? '••••••••' : '',
                  onChange: (event) => onChange({ ...draft, openaiKey: event.target.value }),
                }),
              ),
            )
          : null,
        draft.provider === 'local'
          ? h(LocalTtsFields, {
              t,
              lib: localLib,
              draft,
              onChange,
              capabilities: localCaps,
              probing: localProbing,
              client: localClient,
              dirty: localDirty,
              savedLocal: localSaved,
            })
          : null,
        h(
          'label',
          { className: 'bs-tts-field' },
          h('span', null, t('ttsSpeed')),
          h('select', {
            className: 'bs-tts-select',
            value: String(draft.speed),
            'aria-label': 'ttsSpeed',
            onChange: (event) => onChange({ ...draft, speed: Number(event.target.value) }),
          }, speechSpeedOptions(draft.speed)),
        ),
        manageOffline && moss && draft.provider !== 'moss' && h('button', {
          type: 'button', className: 'bs-moss-shortcut', onClick: () => onChange({ ...draft, provider: 'moss' }),
        }, t('offlineModel'), h('span', null, 'MOSS · ', t(moss.configured ? 'mossInstalled' : 'mossNotInstalled')), h(ChevronRightIcon, { size: 14 })),
      )
    }

    function ttsDraftFrom(settings) {
      return {
        provider: settings ? settings.provider : 'macos',
        voice: settings ? settings.voice : '',
        speed: settings ? settings.speed : 1,
        autoVoice: settings ? settings.autoVoice !== false : true,
        openai: settings && settings.openai ? { ...settings.openai } : { baseUrl: '', model: '', voice: '', format: 'mp3' },
        deepseek: settings && settings.deepseek ? { ...settings.deepseek } : { voice: 'stella' },
        moss: { voice: settings?.moss?.voice || 'Lingyu' },
        edge: settings && settings.edge ? { ...settings.edge } : { voice: '', pitch: 0 },
        // Kept as the stored segment: assets/lib/tts-local-form.mjs normalises it
        // when the local form renders, and still reads the legacy `endpoint`.
        local: settings && settings.local && typeof settings.local === 'object' ? { ...settings.local } : {},
        deepseekKey: '',
        openaiKey: '',
      }
    }

    function ttsDraftVoice(draft) {
      if (draft.provider === 'macos' || draft.provider === 'windows') return draft.autoVoice ? '' : draft.voice
      if (draft.provider === 'deepseek') return draft.deepseek.voice
      if (draft.provider === 'edge') return draft.edge.voice
      if (draft.provider === 'moss') return draft.moss.voice
      if (draft.provider === 'local') return draft.local.voice
      return draft.openai.voice
    }

    function ttsSettingsPatch(draft, settings, localLib) {
      const initial = ttsDraftFrom(settings)
      const patch = {}
      for (const key of ['provider', 'speed', 'autoVoice']) {
        if (draft[key] !== initial[key]) patch[key] = draft[key]
      }
      const section = draft.provider
      if (['deepseek', 'openai', 'edge', 'local', 'moss'].includes(section)) {
        const changed = section === 'local' && localLib
          ? localLib.changedLocalFields(draft.local, initial.local)
          : Object.fromEntries(Object.entries(draft[section]).filter(([key, value]) => value !== initial[section][key]))
        if (Object.keys(changed).length) patch[section] = changed
      }
      // Older clients use the global voice. Update it only when the chosen
      // provider or its voice changes, so another window's edit survives.
      if (section !== 'moss' && (section !== initial.provider || ttsDraftVoice(draft) !== ttsDraftVoice(initial))) {
        patch.voice = ttsDraftVoice(draft) || ''
      }
      return patch
    }

    // The local capabilities segment, if the Host answered with one. Older Hosts
    // and a failed request both yield null, which the status line treats as
    // "nothing proven yet" instead of guessing.
    function localCapabilitiesOf(payload) {
      const local = payload && typeof payload === 'object' ? payload.local : null
      return local && typeof local === 'object' && !Array.isArray(local) ? local : null
    }

    // validateLocalForm() reports locale keys; the dialog shows one line, so they
    // are joined with the field labels from the same shared table.
    function localFormErrorText(t, lib, errors) {
      const parts = []
      for (const [field, key] of Object.entries(errors || {})) {
        const limit = lib.LOCAL_TEXT_LIMITS[field]
        const message = key === 'localErrorTooLong' ? t(key, { max: limit }) : t(key)
        const labelKey = lib.LOCAL_FIELD_LABELS[field]
        parts.push(labelKey === undefined ? message : `${t(labelKey)}: ${message}`)
      }
      return parts.join(' ')
    }

    // describeLocalFailure() returns a locale key plus the HTTP status; only the
    // generic "service refused" copy takes the message as a parameter.
    function localFailureText(t, lib, failure) {
      if (lib === null || lib === undefined) return failure instanceof Error ? failure.message : String(failure)
      const message = failure instanceof Error ? failure.message : String(failure)
      const info = lib.describeLocalFailure({ status: failure ? failure.status : undefined, message })
      return info.key === lib.LOCAL_ERROR_KEYS.requestFailed ? t(info.key, { message: info.message }) : t(info.key)
    }

    function ttsSecretsPatch(draft) {
      const secrets = {}
      if (typeof draft.deepseekKey === 'string' && draft.deepseekKey.trim() !== '') secrets.deepseek = draft.deepseekKey.trim()
      if (typeof draft.openaiKey === 'string' && draft.openaiKey.trim() !== '') secrets.openai = draft.openaiKey.trim()
      return secrets
    }

    // Floating preview card showing the sentence read-aloud is on, or the last
    // one it stopped at. It stays for EPUB as well: the in-page glass band marks
    // the exact words, while the card keeps a readable copy and a position cue.
    function ReaderSpeechCaption({ t, caption, status, onDismiss }) {
      const live = status === 'playing' || status === 'paused' || status === 'loading'
      return h(
        'div',
        { className: 'bs-tts-caption', role: 'status', 'aria-live': 'polite' },
        h(
          'div',
          { className: 'bs-tts-caption-head' },
          h('span', { className: 'bs-tts-caption-label' }, live ? t('ttsCaptionNow') : t('ttsCaptionLast')),
          h('button', {
            type: 'button',
            className: 'bs-tts-caption-close',
            onClick: onDismiss,
            title: t('ttsHideText'),
            'aria-label': t('ttsHideText'),
          }, h(CloseIcon, { size: 12 })),
        ),
        h('div', { className: 'bs-tts-caption-text' }, caption),
      )
    }

    // Reader-owned menu for a text selection: the desktop menu only offers Copy,
    // so the reader adds citation copy, reading the selection and the two
    // annotation actions. The annotation actions are disabled when the selection
    // could not be anchored to the chapter text (fromSelection would return
    // null); they never throw inside the event handler.
    function menuNavigation(event) {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
      const items = [...event.currentTarget.querySelectorAll('[role=menuitem]:enabled')]
      if (!items.length) return
      const index = items.indexOf(document.activeElement)
      const next = { ArrowDown: (index + 1) % items.length, ArrowUp: index <= 0 ? items.length - 1 : index - 1,
        Home: 0, End: items.length - 1 }[event.key]
      event.preventDefault()
      items[next].focus()
    }

    function SelectionMenu({ t, menu, onClose, onCopy, onCopyCite, onSpeak, onHighlight, onUnderline, canAnnotate }) {
      const ref = useRef(null)
      useEffect(() => {
        const node = ref.current
        if (node !== null && typeof node.focus === 'function') node.focus({ preventScroll: true })
      }, [])
      // The menu opens at the pointer, so it must be nudged back inside the
      // reading area instead of being cut off at the right or bottom edge.
      useLayoutEffect(() => {
        const node = ref.current
        if (node === null) return
        const parent = node.offsetParent
        if (parent === null) return
        const maxLeft = Math.max(8, parent.clientWidth - node.offsetWidth - 8)
        const maxTop = Math.max(8, parent.clientHeight - node.offsetHeight - 8)
        node.style.left = `${Math.min(Math.max(8, menu.x), maxLeft)}px`
        node.style.top = `${Math.min(Math.max(8, menu.y), maxTop)}px`
      }, [menu.x, menu.y])
      const item = (label, icon, action, disabled = false) => h('button', {
        type: 'button',
        className: 'bs-selection-item',
        role: 'menuitem',
        disabled: disabled === true,
        onClick: () => {
          if (disabled === true) return
          action()
          onClose()
        },
      }, icon, label)
      return h(
        'div',
        {
          ref,
          className: 'bs-selection-menu',
          onKeyDown: menuNavigation,
          role: 'menu',
          'aria-label': t('selectionMenuLabel'),
          tabIndex: -1,
          style: { left: `${menu.x}px`, top: `${menu.y}px` },
          onContextMenu: (event) => event.preventDefault(),
        },
        h('div', { className: 'bs-selection-preview' }, menu.text),
        item(t('selectionCopy'), svgIcon(16, [
          h('rect', { key: 'a', x: 8, y: 8, width: 13, height: 13, rx: 3 }),
          h('path', { key: 'b', d: 'M5 16a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2' }),
        ]), onCopy),
        item(t('selectionCopyCite'), h(BookIcon, { size: 16 }), onCopyCite),
        h('div', { className: 'bs-selection-divider' }),
        item(t('selectionSpeak'), h(SpeechIcon, { size: 16 }), onSpeak),
        h('div', { className: 'bs-selection-divider' }),
        item(t('selectionHighlight'), h(MarkerIcon, { size: 16 }), onHighlight, canAnnotate !== true),
        item(t('selectionUnderline'), h(UnderlineIcon, { size: 16 }), onUnderline, canAnnotate !== true),
      )
    }

    function ReadAloudBar({ t, base, readAloud, audiobook, onClose, onStart }) {
      const [voiceOpen, setVoiceOpen] = useState(false)
      const [fileConfirm, setFileConfirm] = useState(false)
      // The shelf dialog usually preloaded these; starting read-aloud first in a
      // reader still has to render the local section instead of an empty panel.
      const localLib = useClientLib(base, 'tts-local-form')
      const localClient = useMemo(
        () => (localLib === null
          ? null
          : localLib.createLocalFormClient({ request: (path, options) => requestJson(base, path, options) })),
        [base, localLib],
      )
      const settings = readAloud.settings
      const provider = readAloud.providers.find((item) => item.id === (settings ? settings.provider : ''))
      const speed = settings ? settings.speed : 1
      const status = readAloud.status
      const [draft, setDraft] = useState(null)
      const [saving, setSaving] = useState(false)
      const [saveError, setSaveError] = useState('')

      const draftBaseline = useRef(null)
      const refreshRef = useRef(readAloud.refresh)
      useEffect(() => {
        refreshRef.current = readAloud.refresh
      }, [readAloud.refresh])
      // Initialise once per opening. Depending on the whole controller (a new
      // object each render) used to reset the form on every keystroke, so every
      // change snapped back to the saved settings.
      useEffect(() => {
        if (!voiceOpen || !settings || draftBaseline.current !== null) return
        setSaveError('')
        draftBaseline.current = settings
        setDraft(ttsDraftFrom(settings))
      }, [voiceOpen, settings])
      useEffect(() => {
        if (voiceOpen) refreshRef.current()
        else { draftBaseline.current = null; setDraft(null) }
      }, [voiceOpen])

      useEffect(() => {
        if (!voiceOpen && !fileConfirm) return
        const dismiss = event => {
          if (event.key !== 'Escape' || event.defaultPrevented) return
          event.preventDefault()
          if (saving) return
          if (voiceOpen) setVoiceOpen(false)
          else setFileConfirm(false)
        }
        document.addEventListener('keydown', dismiss)
        return () => document.removeEventListener('keydown', dismiss)
      }, [voiceOpen, fileConfirm, saving])

      if (settings === null) {
        return h('div', { className: 'bs-tts-dock', role: 'toolbar', 'aria-label': t('readAloud') },
          h(Spinner, { small: true }),
          h('span', { className: 'bs-tts-status' }, t('ttsLoading')),
          h('button', { type: 'button', className: 'bs-icon-button', onClick: onClose, title: t('dismiss'), 'aria-label': t('dismiss') }, h(CloseIcon)),
        )
      }

      const save = async () => {
        if (draft === null || saving) return
        setSaving(true)
        setSaveError('')
        try {
          await readAloud.saveSettings(ttsSettingsPatch(draft, draftBaseline.current, localLib), ttsSecretsPatch(draft))
          await readAloud.refresh()
          setVoiceOpen(false)
        } catch (failure) {
          setSaveError(failure instanceof Error ? failure.message : String(failure))
        } finally {
          setSaving(false)
        }
      }

      const label = provider ? speechProviderLabel(t, provider) : (settings.provider || '')
      const statusText = status === 'error'
        ? t('ttsFailed') + ': ' + readAloud.error
        : status === 'loading'
          ? t('ttsLoading')
          : status === 'playing'
            ? t('ttsPlaying')
            : status === 'paused'
              ? t('ttsPaused')
              : readAloud.caption !== '' ? t('ttsStopped') : t('ttsIdle')
      const panels = []
      if (audiobook && audiobook.info !== null) {
        panels.push(h('div', { className: 'bs-tts-file', key: 'audiobook' },
          audiobook.status === 'playing' || audiobook.status === 'paused'
            ? h(React.Fragment, null,
                h('div', { className: 'bs-tts-controls' },
                  h('button', {
                    type: 'button', className: 'bs-icon-button',
                    onClick: () => {
                      if (audiobook.status === 'playing') audiobook.pause()
                      else void audiobook.play()
                    },
                    title: audiobook.status === 'playing' ? t('ttsPause') : t('ttsPlay'),
                    'aria-label': audiobook.status === 'playing' ? t('ttsPause') : t('ttsPlay'),
                  }, audiobook.status === 'playing' ? h(PauseIcon) : h(PlayIcon)),
                  h('span', { className: 'bs-tts-file-time' },
                    formatDuration(audiobook.current) + ' / ' + formatDuration(audiobook.duration || audiobook.info.seconds || 0)),
                  h('button', {
                    type: 'button', className: 'bs-icon-button', onClick: () => audiobook.stop(),
                    title: t('audiobookStop'), 'aria-label': t('audiobookStop'),
                  }, h(CloseIcon)),
                ),
                h('p', { className: 'bs-tts-file-hint' }, t('audiobookFileHint')),
                audiobook.error !== '' ? h('p', { className: 'bs-tts-file-hint bs-tts-error' }, audiobook.error) : null,
              )
            : fileConfirm
              ? h(React.Fragment, null,
                  h('p', { className: 'bs-tts-file-hint' },
                    t('audiobookUseConfirm', {
                      seconds: formatDuration(audiobook.info.seconds || 0),
                      size: formatBytes(audiobook.info.bytes || 0),
                    })),
                  h('div', { className: 'bs-tts-controls' },
                    h('button', { type: 'button', className: 'bs-button', onClick: () => setFileConfirm(false) }, t('cancel')),
                    h('button', {
                      type: 'button', className: 'bs-button bs-button-primary',
                      onClick: () => {
                        setFileConfirm(false)
                        readAloud.stop()
                        void audiobook.play()
                      },
                    }, t('audiobookUseConfirmAction')),
                  ),
                )
              : h('button', {
                  type: 'button', className: 'bs-button bs-tts-file-open',
                  onClick: () => setFileConfirm(true),
                }, t('audiobookUseExisting', {
                  seconds: formatDuration(audiobook.info.seconds || 0),
                  size: formatBytes(audiobook.info.bytes || 0),
                })),
        ))
      }
      if (voiceOpen && draft !== null) {
        panels.push(h('div', { className: 'bs-tts-settings', key: 'voice', role: 'dialog', 'aria-label': t('ttsVoice') },
          h(TtsConfigFields, {
            t,
            base, onMossRefresh: async () => {
              const latest = await readAloud.refresh()
              if (!latest || !draftBaseline.current) return
              draftBaseline.current = { ...draftBaseline.current, provider: latest.settings.provider, moss: latest.settings.moss }
              setDraft(current => current?.provider === 'moss'
                ? { ...current, provider: latest.settings.provider, moss: latest.settings.moss }
                : current)
            },
            providers: readAloud.providers,
            secrets: readAloud.secrets,
            draft,
            onChange: setDraft,
            localLib,
            localClient,
            localCaps: readAloud.local,
            // Same saved-segment rule as the settings dialog: the voice list is
            // read from the stored endpoint, so a dirty endpoint cannot refresh.
            localSaved: settings.local ? settings.local : null,
          }),
          saveError !== '' ? h('p', { className: 'bs-tts-error' }, saveError) : null,
          h('div', { className: 'bs-tts-actions' },
            h('button', { type: 'button', className: 'bs-button', onClick: () => setVoiceOpen(false), disabled: saving }, t('cancel')),
            h('button', { type: 'button', className: 'bs-button bs-button-primary', onClick: save, disabled: saving || (draft.provider === 'moss' && !readAloud.providers.find(item => item.id === 'moss')?.configured) }, saving ? t('saving') : t('save')),
          ),
        ))
      }
      return h(
        React.Fragment,
        null,
        panels.length > 0 ? h('div', { className: 'bs-tts-panels' }, panels) : null,
        h(
          'div',
          { className: 'bs-tts-dock', role: 'toolbar', 'aria-label': t('readAloud') },
          h('button', {
            type: 'button', className: 'bs-icon-button',
            onClick: () => {
              if (audiobook && audiobook.running) audiobook.stop()
              if (status === 'idle') {
                // This click is the gesture that permits later programmatic playback.
                readAloud.unlock()
                if (typeof onStart === 'function') onStart()
                return
              }
              readAloud.toggle()
            },
            title: status === 'playing' ? t('ttsPause') : t('ttsPlay'),
            'aria-label': status === 'playing' ? t('ttsPause') : t('ttsPlay'),
          }, status === 'playing' ? h(PauseIcon) : h(PlayIcon)),
          h('button', {
            type: 'button', className: 'bs-icon-button', onClick: readAloud.prev,
            title: t('ttsPrevious'), 'aria-label': t('ttsPrevious'),
          }, h(ChevronLeftIcon, { size: 15 })),
          h('button', {
            type: 'button', className: 'bs-icon-button', onClick: readAloud.next,
            title: t('ttsNext'), 'aria-label': t('ttsNext'),
          }, h(ChevronRightIcon, { size: 15 })),
          h('span', { className: 'bs-tts-status', title: statusText }, statusText),
          h(
            'label',
            { className: 'bs-tts-speed' },
            h('span', null, t('ttsSpeed')),
            h('select', {
              className: 'bs-tts-select',
              value: String(speed),
              'aria-label': t('ttsSpeed'),
              onChange: (event) => { void readAloud.saveSettings({ speed: Number(event.target.value) }) },
            }, [0.75, 1, 1.25, 1.5, 2].map((value) => h('option', { key: value, value: String(value) }, value + '×'))),
          ),
          h('button', {
            type: 'button', className: 'bs-button bs-tts-voice', onClick: () => setVoiceOpen((value) => !value),
            title: readAloud.activeVoiceLabel !== '' ? label + ' · ' + readAloud.activeVoiceLabel : t('ttsVoice'),
            'aria-label': t('ttsVoice'),
            'aria-expanded': voiceOpen,
          }, label),
          h('button', { type: 'button', className: 'bs-icon-button', onClick: onClose, title: t('dismiss'), 'aria-label': t('dismiss') }, h(CloseIcon)),
        ),
      )
    }

    // ----- [ui:dialogs] -----
    // Shelf settings dialog (reading/speech/other tabs) and the audiobook file
    // loader that follows it.

    function PreferenceIcon({ name }) {
      if (name === 'reading') return h(BookIcon, { size: 18 })
      if (name === 'speech') return h(SpeechIcon, { size: 18 })
      if (name === 'other') return h(SettingsIcon, { size: 17 })
      return svgIcon(18, [
        h('circle', { key: 'circle', cx: 12, cy: 12, r: 9 }),
        h('path', { key: 'half', d: 'M12 3a9 9 0 0 0 0 18z', fill: 'currentColor' }),
      ])
    }

    function containTab(event) {
      if (event.key !== 'Tab') return
      const fields = [...event.currentTarget.querySelectorAll('button:enabled,input:enabled,select:enabled,summary')]
        .filter(node => node.tabIndex >= 0 && node.getClientRects().length)
      const first = fields[0], last = fields.at(-1)
      if (event.shiftKey && last && (event.target === first || event.target === event.currentTarget)) { event.preventDefault(); last.focus() }
      if (!event.shiftKey && event.target === last) { event.preventDefault(); first.focus() }
    }

    function ShelfSettingsDialog({
      t, base, onClose, defaults, onDefaultsChange, workspaces, discussionWorkspace,
      onDiscussionWorkspaceChange, appleBooksAvailable, appleBooksEnabled, onAppleBooksEnabledChange,
      shelfTheme, setShelfTheme, readerTheme, setReaderTheme,
      initialTab = 'reading',
    }) {
      const [tab, setTab] = useState(initialTab === 'speech' ? 'speech' : 'reading')
      const [panel, setPanel] = useState(null)
      const [draft, setDraft] = useState(null)
      const [saving, setSaving] = useState(false)
      const [testing, setTesting] = useState(false)
      const [error, setError] = useState('')
      const [notice, setNotice] = useState('')
      const [cache, setCache] = useState(null)
      const [storage, setStorage] = useState(null)
      // Local-engine facts (reachability, voice endpoint, preset table) come from
      // the capabilities route; the form never guesses them from the draft.
      const [localCaps, setLocalCaps] = useState(null)
      const [localProbing, setLocalProbing] = useState(false)
      const localLib = useClientLib(base, 'tts-local-form')
      const localClient = useMemo(
        () => (localLib === null
          ? null
          : localLib.createLocalFormClient({ request: (path, options) => requestJson(base, path, options) })),
        [base, localLib],
      )
      // `?probe=1` is the documented "check the service now" action, so the
      // status line refreshes after a save or a test instead of trusting a TTL.
      const refreshLocalCapabilities = useCallback(async (probe) => {
        setLocalProbing(true)
        try {
          const payload = await requestJson(base, probe ? '/tts/capabilities?probe=1' : '/tts/capabilities')
          setLocalCaps(localCapabilitiesOf(payload))
        } catch {
          // Keep the previous status: a failed refresh proves nothing about the engine.
        } finally {
          setLocalProbing(false)
        }
      }, [base])
      const workspaceChoices = Array.isArray(workspaces) ? workspaces.filter((item) => item && typeof item.workspaceId === 'string') : null
      const selectedWorkspace = workspaceChoices !== null && workspaceChoices.some((item) => item.workspaceId === discussionWorkspace) ? discussionWorkspace : ''

      useEffect(() => {
        let cancelled = false
        requestJson(base, '/tts/capabilities')
          .then((payload) => {
            if (cancelled) return
            setPanel({ settings: payload.settings || null, providers: payload.providers || [], secrets: payload.secrets || {} })
            setDraft(ttsDraftFrom(payload.settings || null))
            setLocalCaps(localCapabilitiesOf(payload))
            setCache(payload.cache || null)
            setStorage(payload.storage || null)
          })
          .catch(() => {
            if (cancelled) return
            setDraft(ttsDraftFrom(null))
            setLocalCaps(null)
          })
        return () => { cancelled = true }
      }, [base])

      // Re-read the engine status when the speech page becomes visible; the first
      // answer above may be minutes old by the time the user opens it.
      useEffect(() => {
        if (tab !== 'speech') return
        void refreshLocalCapabilities(false)
      }, [tab, refreshLocalCapabilities])

      useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key !== 'Escape' || event.defaultPrevented || saving) return
          event.preventDefault()
          event.stopPropagation()
          onClose()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [onClose, saving])

      const saveSpeech = async () => {
        if (draft === null || saving) return
        setSaving(true)
        setError('')
        setNotice('')
        try {
          // The Host would accept a half-empty local segment, but then every
          // synthesis fails with "not configured"; reject it here with the same
          // copy the Plugins page uses.
          if (draft.provider === 'local' && localLib !== null) {
            const check = localLib.validateLocalForm(draft.local)
            if (!check.ok) {
              setError(localFormErrorText(t, localLib, check.errors))
              return
            }
          }
          const payload = await requestJson(base, '/tts/settings', {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ settings: ttsSettingsPatch(draft, panel ? panel.settings : null, localLib), secrets: ttsSecretsPatch(draft) }),
          })
          if (payload && payload.settings) {
            setPanel({ settings: payload.settings, providers: panel ? panel.providers : [], secrets: panel ? panel.secrets : {} })
            setDraft(ttsDraftFrom(payload.settings))
            // Key flags live on the capabilities route; refresh them so the
            // dialog shows that a pasted key is now stored. A local save also
            // probes the engine so the status line reflects the new address.
            try {
              const capabilities = await requestJson(base, draft.provider === 'local' ? '/tts/capabilities?probe=1' : '/tts/capabilities')
              setPanel({ settings: payload.settings, providers: capabilities.providers || [], secrets: capabilities.secrets || {} })
              setLocalCaps(localCapabilitiesOf(capabilities))
            } catch {
              // Keep the saved settings even if the refresh fails.
            }
          }
          setNotice(t('settingsSaved'))
        } catch (failure) {
          setError(t('ttsSaveFailed', { message: failure instanceof Error ? failure.message : String(failure) }))
        } finally {
          setSaving(false)
        }
      }

      const testSpeech = async () => {
        if (draft === null || saving) return
        setSaving(true)
        setError('')
        setNotice('')
        if (draft.provider === 'local' && localClient !== null) {
          // The engine synthesizes with the saved settings, and the first request
          // after a change may load weights: keep the long cold-start budget and
          // never retry, or a slow first request would load the model twice.
          setTesting(true)
          try {
            await localClient.test(draft.local, { text: t('ttsTestText'), speed: draft.speed })
            setNotice(t('ttsTestOk'))
          } catch (failure) {
            const message = isTimeoutFailure(failure)
              ? t('ttsTimeout')
              : localFailureText(t, localLib, failure)
            setError(t('ttsTestFailed', { message }))
          } finally {
            setTesting(false)
            setSaving(false)
            void refreshLocalCapabilities(true)
          }
          return
        }
        try {
          const controller = new AbortController()
          const timer = setTimeout(() => controller.abort(), TTS_TEST_TIMEOUT_MS)
          try {
            await requestJson(base, '/tts/synthesize', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({
                provider: draft.provider,
                voice: ttsDraftVoice(draft),
                speed: draft.speed,
                text: t('ttsTestText'),
              }),
              signal: controller.signal,
            })
          } finally {
            clearTimeout(timer)
          }
          setNotice(t('ttsTestOk'))
        } catch (failure) {
          const message = isTimeoutFailure(failure) ? t('ttsTimeout') : failure instanceof Error ? failure.message : String(failure)
          setError(t('ttsTestFailed', { message }))
        } finally {
          setSaving(false)
        }
      }

      const changeDirectory = async (kind, action) => {
        if (saving) return
        setSaving(true)
        setError('')
        setNotice('')
        try {
          const result = await requestJson(base, '/tts/storage', {
            method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind, action }),
          })
          if (result.cancelled) return
          setStorage(result.storage)
          setCache(result.cache)
          setNotice(t('ttsLocationSaved'))
        } catch (failure) {
          setError(t(failure?.status === 503 ? 'ttsPickerUnavailable' : 'ttsLocationFailed'))
        } finally {
          setSaving(false)
        }
      }

      const clearCache = async () => {
        setSaving(true)
        setError('')
        setNotice('')
        try {
          await requestJson(base, '/tts/cache', { method: 'DELETE' })
          setCache({ entries: 0, bytes: 0 })
          setNotice(t('ttsCacheCleared'))
        } catch (failure) {
          setError(failure instanceof Error ? failure.message : String(failure))
        } finally {
          setSaving(false)
        }
      }

      const audioLocation = kind => {
        const location = storage?.[kind]
        const isCache = kind === 'cache'
        const path = location?.path || ''
        const separator = path.includes('\\') ? '\\' : '/'
        const parts = path.split(separator)
        const compact = parts.length > 3 ? ['…', ...parts.slice(-2)].join(separator) : path
        if (!location && !isCache) return null
        const label = t(isCache ? 'ttsCacheTitle' : 'ttsAudiobookFolder')
        const action = (id, key) => h('button', {
          type: 'button', className: id === 'reset' ? 'bs-button bs-audio-reset' : 'bs-button',
          disabled: saving, 'data-action': id, 'aria-label': label + ' · ' + t(key),
          onClick: () => changeDirectory(kind, id),
        }, t(key))
        return h('div', { className: 'bs-audio-location', 'data-storage': kind },
          h('div', null, label,
            isCache && cache && h('span', null, ' · ', t('ttsCacheStats', { count: cache.entries, size: formatBytes(cache.bytes) || '0 B' })),
            location && (path === compact
              ? h('span', { className: 'bs-audio-path' }, path)
              : h('details', { key: path },
                  h('summary', { title: path }, h('span', null, compact), h(ChevronRightIcon, { size: 12 })),
                  h('span', { className: 'bs-audio-path' }, path)))),
          h('div', { className: 'bs-audio-actions' },
            location?.custom && action('reset', 'ttsLocationReset'),
            location && action('choose', 'ttsLocationChoose'),
            isCache && h('button', { type: 'button', className: 'bs-button', onClick: clearCache,
              disabled: saving || !cache?.entries }, t('ttsCacheClear'))))
      }

      const dialogRef = useRef(null)
      useLayoutEffect(() => {
        const before = document.activeElement
        dialogRef.current?.querySelector('[aria-selected=true]')?.focus({ preventScroll: true })
        return () => before?.focus?.({ preventScroll: true })
      }, [])
      const navigateTabs = event => {
        const index = tabs.findIndex(([key]) => key === tab)
        const next = { ArrowLeft: (index + tabs.length - 1) % tabs.length, ArrowRight: (index + 1) % tabs.length,
          Home: 0, End: tabs.length - 1 }[event.key]
        if (typeof next !== 'number') return
        event.preventDefault()
        setTab(tabs[next][0])
        event.currentTarget.children[next].focus()
      }
      const tabs = [
        ['reading', t('settingsTabReading')],
        ['appearance', t('settingsTabAppearance')],
        ['speech', t('settingsTabSpeech')],
        ['other', t('settingsTabOther')],
      ]

      // The test button synthesizes with the saved local segment, so tell the
      // user when the form differs from it instead of letting them debug a ghost.
      const localDirty = localLib !== null && draft !== null && panel !== null && panel.settings && panel.settings.local
        ? JSON.stringify(localLib.toLocalPatch(draft.local)) !== JSON.stringify(localLib.toLocalPatch(panel.settings.local))
        : false
      // Same reason for the voice list: the Host reads the saved endpoint, so the
      // form needs the stored segment to decide whether a refresh is meaningful.
      const localSaved = panel !== null && panel.settings && panel.settings.local ? panel.settings.local : null

      let body
      if (tab === 'appearance') {
        body = h(React.Fragment, null,
          h(ThemeChoices, { t, scope: 'shelf', value: shelfTheme, onChange: setShelfTheme }),
          h(ThemeChoices, { t, scope: 'reader', value: readerTheme, onChange: setReaderTheme, defaults }))
      } else if (tab === 'reading') {
        body = h(ReadingDefaults, { t, settings: defaults, onChange: onDefaultsChange, readerTheme })
      } else {
        body = tab === 'speech'
          ? h(
              'div',
              { className: 'bs-pref-speech' },
              h('div', { className: 'bs-pref-group' },
              draft === null || panel === null
                ? h('p', { className: 'bs-settings-hint' }, t('ttsLoading'))
                : h(TtsConfigFields, {
                    t, manageOffline: true,
                    base, onMossRefresh: async () => {
                      const latest = await requestJson(base, '/tts/capabilities')
                      setPanel(latest)
                      if (latest.settings.provider === 'moss' || !latest.providers.find(item => item.id === 'moss')?.configured) {
                        setDraft(current => current?.provider === 'moss'
                          ? { ...current, provider: latest.settings.provider, moss: latest.settings.moss }
                          : current)
                      }
                    },
                    providers: panel.providers,
                    secrets: panel.secrets,
                    draft,
                    onChange: next => { setNotice(''); setError(''); setDraft(next) },
                    localLib,
                    localClient,
                    localCaps,
                    localProbing,
                    localDirty,
                    localSaved,
                  })),
              h('div', { className: 'bs-settings-cache' }, audioLocation('audiobooks'), audioLocation('cache')),
            )
          : h('div', { className: 'bs-pref-connections' },
              workspaceChoices !== null && typeof onDiscussionWorkspaceChange === 'function' &&
                h('div', { className: 'bs-pref-group' },
                  h('label', { className: 'bs-setting-row' },
                    h('span', null, t('discussionWorkspaceSetting')),
                    h('select', {
                      className: 'bs-setting-select', value: selectedWorkspace, 'aria-label': t('discussionWorkspaceSetting'),
                      onChange: event => onDiscussionWorkspaceChange(event.target.value),
                    }, h('option', { value: '' }, t('discussionWorkspaceAsk')),
                    workspaceChoices.map(item => h('option', { key: item.workspaceId, value: item.workspaceId, title: item.path },
                      workspaceName(item, workspaceChoices))))),
                  h('p', { className: 'bs-settings-hint' }, t('discussionWorkspaceSettingHint')),
                  selectedWorkspace && h(DiscussionScope, { key: selectedWorkspace, t, preset: selectedWorkspace })),
              appleBooksAvailable === true && typeof onAppleBooksEnabledChange === 'function' &&
                h('div', { className: 'bs-pref-group' },
                  h('label', { className: 'bs-setting-toggle' },
                    h('span', null, t('appleBooksImportToggle')),
                    h('input', { type: 'checkbox', role: 'switch', checked: Boolean(appleBooksEnabled),
                      onChange: event => onAppleBooksEnabledChange(event.target.checked) }))),
            )
      }

      return h(
        React.Fragment,
        null,
        h('div', { className: 'bs-apple-backdrop', onClick: saving ? undefined : onClose }),
        h(
          'div',
          {
            ref: dialogRef,
            className: 'bs-apple-dialog bs-settings-dialog',
            onKeyDown: containTab,
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': t('settingsTitle'),
            onClick: (event) => event.stopPropagation(),
          },
          h('header', { className: 'bs-apple-head' },
            h('h2', { className: 'bs-apple-title' }, t('settingsTitle')),
            h('button', { type: 'button', className: 'bs-icon-button', onClick: onClose, disabled: saving,
              title: t('dismiss'), 'aria-label': t('dismiss') }, h(CloseIcon, { size: 16 }))),
          h('div', { className: 'bs-settings-tabs', role: 'tablist', onKeyDown: navigateTabs, 'aria-label': t('settingsTitle') },
            tabs.map(([key, label]) => h('button', {
              key, type: 'button', role: 'tab', className: 'bs-settings-tab', 'aria-selected': tab === key,
              tabIndex: tab === key ? 0 : -1, onClick: () => setTab(key),
            }, h(PreferenceIcon, { name: key }), label))),
          h('div', { key: tab, role: 'tabpanel', 'aria-label': tabs.find(([key]) => key === tab)[1],
            className: 'bs-settings-body', 'data-tab': tab }, body),
          tab === 'speech' && h('div', { className: 'bs-settings-foot' },
            testing ? h('p', { className: 'bs-settings-notice bs-settings-testing', role: 'status' },
              t('localTesting') + ' ' + t('localColdStartHint')) : null,
            error && h('p', { className: 'bs-rename-error', role: 'alert' }, error),
            notice && h('p', { className: 'bs-settings-notice', role: 'status' }, notice),
            h('div', { className: 'bs-settings-actions' },
              draft?.provider !== 'moss' && h('button', { type: 'button', className: 'bs-button', onClick: testSpeech, disabled: saving || draft === null || (draft.provider === 'local' && localDirty) }, t('ttsTest')),
              h('button', { type: 'button', className: 'bs-button bs-button-primary', onClick: saveSpeech,
                disabled: saving || draft === null || (draft.provider === 'moss' && !panel?.providers.find(item => item.id === 'moss')?.configured) }, t('settingsSaveSpeech')))),
        ),
      )
    }

    // Plays the whole-book WAV rendered from the shelf menu. It is a single
    // file, so it has no sentence captions and never follows the page; the
    // reader keeps that mode separate from live read-aloud on purpose.
    function useAudiobookFile({ base, book }) {
      const [info, setInfo] = useState(null)
      const [status, setStatus] = useState('idle')
      const [current, setCurrent] = useState(0)
      const [duration, setDuration] = useState(0)
      const [error, setError] = useState('')
      const audioRef = useRef(null)
      const aliveRef = useRef(true)
      const url = resourceUrl(base, `${API_ROOT}/books/${book.id}/audio/file`)

      const refresh = useCallback(async () => {
        try {
          const payload = await requestJson(base, `/books/${book.id}/audio`)
          if (!aliveRef.current) return
          setInfo(payload.state && payload.state.audio ? payload.state.audio : null)
        } catch {
          // No generated audio is a normal state, not an error.
        }
      }, [base, book.id])

      useEffect(() => {
        aliveRef.current = true
        void refresh()
        return () => { aliveRef.current = false }
      }, [refresh])

      const element = useCallback(() => {
        if (audioRef.current === null) {
          const node = new Audio(url)
          node.preload = 'metadata'
          node.addEventListener('loadedmetadata', () => {
            if (Number.isFinite(node.duration) && node.duration > 0) setDuration(node.duration)
          })
          node.addEventListener('timeupdate', () => setCurrent(node.currentTime || 0))
          node.addEventListener('ended', () => { setCurrent(0); setStatus('idle') })
          node.addEventListener('playing', () => { setError(''); setStatus('playing') })
          node.addEventListener('pause', () => setStatus((value) => (value === 'playing' ? 'paused' : value)))
          node.addEventListener('error', () => {
            setStatus('idle')
            setError('audio playback failed')
          })
          audioRef.current = node
        }
        return audioRef.current
      }, [url])

      const play = useCallback(async () => {
        try {
          const node = element()
          await node.play()
          if (aliveRef.current) setStatus('playing')
        } catch (failure) {
          if (!aliveRef.current) return
          setError(failure instanceof Error ? failure.message : String(failure))
          setStatus('idle')
        }
      }, [element])

      const pause = useCallback(() => {
        if (audioRef.current !== null) audioRef.current.pause()
      }, [])

      const stop = useCallback(() => {
        const node = audioRef.current
        if (node !== null) {
          node.pause()
          try { node.currentTime = 0 } catch { /* not seekable yet */ }
        }
        setCurrent(0)
        setStatus('idle')
      }, [])

      useEffect(() => () => {
        const node = audioRef.current
        if (node !== null) {
          node.pause()
          node.removeAttribute('src')
          try { node.load() } catch { /* detached */ }
        }
      }, [])

      return {
        info,
        status,
        current,
        duration,
        error,
        refresh,
        play,
        pause,
        stop,
        running: status === 'playing' || status === 'paused',
      }
    }

    // ===== [chrome] =====
    // Reader shell: top bar, aside, read-aloud dock, selection menu and the
    // overlay chrome they open.

    function pageShortcut(event, turn) {
      if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.target?.closest?.('input,textarea,select,summary,[contenteditable],[role="slider"],[role="dialog"],[role="menu"],.bs-tts-dock,.bs-epub-toc')) return
      if (event.target?.closest?.('.bs-reader')?.querySelector('.bs-popover-backdrop,.bs-discussion-backdrop')) return
      const space = event.key === ' '
      if (space ? event.target?.closest?.('button,a') : event.shiftKey) return
      const previous = event.key === 'ArrowLeft' || event.key === 'PageUp' || (space && event.shiftKey)
      if (!previous && event.key !== 'ArrowRight' && event.key !== 'PageDown' && !space) return
      event.preventDefault()
      turn(previous ? -1 : 1)
    }

    // Wheel momentum often outlives the current chapter document. Keep the
    // burst in the reader, and leave tables, selection and PDF panning alone.
    function bindPageGestures(node, burst, turn) {
      const frame = node.nodeType === 9
      const doc = frame ? node : node.ownerDocument
      const eligible = event => !event.defaultPrevented && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey &&
        !event.target?.closest?.('a,button,input,select,textarea,summary,video,audio,.bb-table-wrap,pre,[contenteditable]') &&
        (frame || node.scrollWidth <= node.clientWidth + 1) && doc.getSelection()?.isCollapsed !== false
      const wheel = event => {
        if (Math.abs(event.deltaX) <= Math.abs(event.deltaY) * 1.4 || !eligible(event)) return
        event.preventDefault()
        const now = performance.now()
        if (!burst.current || now - burst.current.last > 190) burst.current = { delta: 0, turned: false }
        const state = burst.current
        state.last = now
        if (state.turned) return
        state.delta += event.deltaX * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 100 : 1)
        if (Math.abs(state.delta) < 48) return
        state.turned = true
        turn(Math.sign(state.delta))
      }
      let start = null
      const down = event => {
        start = event.isPrimary && event.button === 0 && eligible(event)
          ? { x: event.clientX, y: event.clientY, id: event.pointerId, time: performance.now() } : null
      }
      const up = event => {
        const origin = start
        start = null
        if (!origin || origin.id !== event.pointerId || !eligible(event) || performance.now() - origin.time > 650) return
        const dx = event.clientX - origin.x, dy = event.clientY - origin.y
        if (event.pointerType === 'touch' && Math.abs(dx) > Math.max(48, 1.5 * Math.abs(dy))) {
          turn(-Math.sign(dx))
          return
        }
        if (Math.hypot(dx, dy) > 4) return
        if (frame && event.target?.closest?.('img,svg,figure')) return
        const width = frame ? doc.documentElement.clientWidth : node.clientWidth
        const x = frame ? origin.x : origin.x - node.getBoundingClientRect().left
        const margin = Math.min(48, width * .07)
        if (x < 0 || x >= width || (x > margin && x < width - margin)) return
        // A narrow page margin can overlap real text. Preserve double-click
        // selection by checking the glyph under the pointer before turning.
        const caret = doc.caretRangeFromPoint?.(event.clientX, event.clientY)
        if (caret?.startContainer.nodeType === 3) {
          caret.selectNodeContents(caret.startContainer)
          if ([...caret.getClientRects()].some(r => r.left <= event.clientX && r.right >= event.clientX &&
            r.top <= event.clientY && r.bottom >= event.clientY)) return
        }
        turn(x < width / 2 ? -1 : 1)
      }
      node.addEventListener('wheel', wheel, { passive: false })
      node.addEventListener('pointerdown', down)
      node.addEventListener('pointerup', up)
      return () => {
        node.removeEventListener('wheel', wheel)
        node.removeEventListener('pointerdown', down)
        node.removeEventListener('pointerup', up)
      }
    }

    function PageNavigation({ t, pages, progress }) {
      const [target, setTarget] = useState(null)
      const button = useRef(null)
      const close = useCallback(() => {
        setTarget(null)
        button.current?.focus({ preventScroll: true })
      }, [])
      const open = target !== null
      useEffect(() => {
        if (!open) return
        const escape = event => {
          if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close() }
        }
        document.addEventListener('keydown', escape)
        return () => document.removeEventListener('keydown', escape)
      }, [open, close])
      const title = t(pages.local ? 'jumpChapterPage' : 'jumpPage')
      const turnButton = (direction, label, Icon, disabled) => h('button', {
        type: 'button', className: 'bs-icon-button', disabled,
        title: label, 'aria-label': label, onClick: () => pages.turn(direction),
        'aria-keyshortcuts': direction < 0 ? 'ArrowLeft PageUp Shift+Space' : 'ArrowRight PageDown Space',
      }, h(Icon, { size: 21 }))
      return h('footer', { className: 'bs-page-nav' },
        turnButton(-1, t('previousPage'), ChevronLeftIcon, pages.first),
        h('button', {
          type: 'button', ref: button, className: 'bs-control-label bs-page-number',
          title, 'aria-haspopup': 'dialog', 'aria-expanded': open,
          onClick: () => setTarget(String(pages.current)),
        }, h('span', { 'aria-live': 'polite', 'aria-atomic': 'true' }, pages.label)),
        turnButton(1, t('nextPage'), ChevronRightIcon, pages.last),
        h('span', { className: 'bs-control-label bs-percent' }, Math.round(progress.percent * 100) + '%'),
        open && h(React.Fragment, null,
          h('div', { className: 'bs-popover-backdrop', onClick: close }),
          h('form', {
            className: 'bs-page-jump', role: 'dialog', 'aria-label': title,
            onSubmit: event => {
              event.preventDefault()
              const page = Number(target)
              if (!Number.isInteger(page) || page < 1 || page > pages.total) return
              close()
              pages.jump(page)
            },
          },
            h('label', null, title,
              h('input', { type: 'number', inputMode: 'numeric', min: 1, max: pages.total, required: true,
                value: target, onChange: event => setTarget(event.target.value), autoFocus: true,
                onFocus: event => event.target.select() })),
            h('span', null, '/ ' + pages.total),
            h('button', { type: 'submit', className: 'bs-button' }, t('jumpSubmit')),
            h('button', { type: 'button', className: 'bs-icon-button', title: t('dismiss'), 'aria-label': t('dismiss'), onClick: close }, h(CloseIcon)),
          ),
        ),
      )
    }

    function ReaderShell({ t, base, book, pagination, dismissTools, readerTheme, onBack, navigationToggle, controls, children, state, progress, speech, readerState }) {
      const shellRef = useRef(null)
      const chromeRef = useRef(null)
      const [focusMode, setFocusMode] = useState(false)
      const [isFullscreen, setIsFullscreen] = useState(false)
      const [ttsOpen, setTtsOpen] = useState(false)
      const audiobook = useAudiobookFile({ base, book })

      useEffect(() => {
        if (ttsOpen) void audiobook.refresh()
      }, [ttsOpen, audiobook.refresh])

      // Opening the dock selects the current sentence right away: the highlight
      // and preview must not wait for the first audio request.
      const speechRef = useRef(null)
      useEffect(() => {
        speechRef.current = speech
      }, [speech])
      const audiobookRef = useRef(audiobook)
      useEffect(() => {
        audiobookRef.current = audiobook
      }, [audiobook])

      // One close path for the dock button, the toolbar toggle, Escape and
      // focus mode: stop both players and drop the caption and sentence
      // highlight so the control returns to its unselected state.
      const closeSpeech = useCallback(() => {
        const current = speechRef.current
        if (current !== null) {
          current.readAloud.stop()
          current.readAloud.clearCaption()
          if (typeof current.clearHighlight === 'function') current.clearHighlight()
        }
        audiobookRef.current.stop()
        setTtsOpen(false)
      }, [])
      useEffect(() => {
        if (!ttsOpen || focusMode) return
        const current = speechRef.current
        if (!current || typeof current.preview !== 'function') return
        if (current.readAloud.running) return
        void current.preview()
      }, [ttsOpen, focusMode])

      useEffect(() => {
        if (!focusMode || !ttsOpen) return
        closeSpeech()
      }, [focusMode, ttsOpen, closeSpeech])

      useEffect(() => {
        const onChange = () => setIsFullscreen(document.fullscreenElement === shellRef.current)
        document.addEventListener('fullscreenchange', onChange)
        return () => document.removeEventListener('fullscreenchange', onChange)
      }, [])

      useLayoutEffect(() => {
        const shell = shellRef.current, chrome = chromeRef.current
        if (!shell || !chrome) return undefined
        const measure = () => {
          const top = Math.ceil(chrome.getBoundingClientRect().bottom - shell.getBoundingClientRect().top + 8)
          shell.style.setProperty('--bs-popover-top', `${top}px`)
        }
        measure()
        if (typeof ResizeObserver === 'undefined') return undefined
        const observer = new ResizeObserver(measure)
        observer.observe(chrome)
        return () => observer.disconnect()
      }, [focusMode, isFullscreen])

      const toggleFullscreen = useCallback(() => {
        const node = shellRef.current
        if (node === null) return
        if (document.fullscreenElement !== null) {
          if (typeof document.exitFullscreen === 'function') document.exitFullscreen().catch(() => undefined)
          return
        }
        if (typeof node.requestFullscreen === 'function') node.requestFullscreen().catch(() => undefined)
      }, [])

      const leavingRef = useRef(false)
      const back = useCallback(async () => {
        if (leavingRef.current) return
        leavingRef.current = true
        try {
          await onBack(progress ? progress.percent : null)
        } finally {
          leavingRef.current = false
        }
      }, [onBack, progress?.percent])

      useEffect(() => {
        const onKeyDown = event => {
          if (event.key !== 'Escape' || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
          event.preventDefault()
          if (ttsOpen) closeSpeech()
          else if (focusMode) setFocusMode(false)
          else void back()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [ttsOpen, focusMode, closeSpeech, back])

      return h(
        'section',
        {
          ref: shellRef,
          ...themeProps(readerTheme),
          className: focusMode ? 'bs-root bs-reader bs-reader-focus' : 'bs-root bs-reader',
          'data-focus-mode': focusMode ? 'true' : undefined,
          'aria-label': t('readerLabel', { title: book.title }),
        },
        h('style', { key: 'style' }, CSS),
        focusMode
          ? null
          : h(
              'header',
              {
                className: 'bs-reader-bar', ref: chromeRef,
                // A toolbar click can switch tools in one step. Panel buttons
                // manage their own toggle so a second click still closes them.
                onClickCapture: event => {
                  if (!event.target.closest('[data-panel]')) dismissTools()
                },
              },
              h('div', { className: 'bs-reader-navigation' },
                h('button', {
                  type: 'button',
                  className: 'bs-icon-button',
                  onClick: back,
                  title: t('back'),
                  'aria-label': t('back'),
                }, h(ArrowLeftIcon, { size: 25 })),
                navigationToggle,
              ),
              h(
                'div',
                { className: 'bs-reader-title-wrap' },
                h('div', { className: 'bs-reader-title', title: book.title }, book.title),
                h('div', { className: 'bs-reader-sub' }, state || [book.author || t('unknownAuthor'), String(book.format || '').toUpperCase(), formatBytes(book.bytes)].filter(Boolean).join(' · ')),
              ),
              h(
                'div',
                { className: 'bs-reader-controls' },
                controls,
                speech
                  ? h(
                      'button',
                      {
                        key: 'read-aloud',
                        type: 'button',
                        className: 'bs-icon-button',
                        onClick: () => {
                          if (ttsOpen) closeSpeech()
                          else setTtsOpen(true)
                        },
                        'aria-pressed': ttsOpen,
                        'aria-expanded': ttsOpen,
                        title: t('readAloud'),
                        'aria-label': t('readAloud'),
                      },
                      h(SpeechIcon, { size: 22 }),
                    )
                  : null,
                h('span', { key: 'shell-div', className: 'bs-divider' }),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'bs-icon-button',
                    onClick: () => setFocusMode(true),
                    title: t('immersive'),
                    'aria-label': t('immersive'),
                  },
                  h(ImmersiveIcon, { size: 22 }),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'bs-icon-button',
                    onClick: toggleFullscreen,
                    'aria-pressed': isFullscreen,
                    title: isFullscreen ? t('exitFullscreen') : t('fullscreen'),
                    'aria-label': isFullscreen ? t('exitFullscreen') : t('fullscreen'),
                  },
                  isFullscreen ? h(MinimizeIcon, { size: 20 }) : h(FullscreenIcon, { size: 20 }),
                ),
              ),
            ),
        readerState.saveErrorKey
          ? h('div', { className: 'bs-banner bs-banner-error', role: 'alert' },
              h('span', null, t(readerState.saveErrorKey)),
              h('button', { type: 'button', className: 'bs-button', onClick: () => { void readerState.flush() } }, t('retry')))
          : null,
        readerState.loadFailed
          ? h(ReaderState, { error: true, message: t('readingLoadFailed'), onRetry: readerState.retryLoad, retryLabel: t('retry') })
          : children,
        focusMode || !speech
          ? null
          : h(
              'div',
              { className: 'bs-tts-overlay', 'data-dock': ttsOpen ? 'open' : 'closed' },
              speech.readAloud.caption !== ''
                ? h(ReaderSpeechCaption, {
                    t,
                    caption: speech.readAloud.caption,
                    status: speech.readAloud.status,
                    onDismiss: speech.readAloud.clearCaption,
                  })
                : null,
              ttsOpen
                ? h(ReadAloudBar, {
                    t,
                    base,
                    readAloud: speech.readAloud,
                    audiobook,
                    onStart: () => {
                      audiobook.stop()
                      speech.start()
                    },
                    onClose: closeSpeech,
                  })
                : null,
            ),
        pagination && progress ? h(PageNavigation, { key: pagination.local ? 'chapter' : 'book', t, pages: pagination, progress }) : null,
        focusMode ? null : progress ? h(ReadingProgress, { t, percent: progress.percent, onSeek: progress.onSeek }) : null,
        focusMode
          ? h(
              'div',
              { className: 'bs-focus-controls' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'bs-icon-button',
                  onClick: back,
                  title: t('back'),
                  'aria-label': t('back'),
                },
                h(ArrowLeftIcon, { size: 25 }),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'bs-icon-button',
                  'data-exit-focus': true,
                  onClick: () => setFocusMode(false),
                  title: t('exitImmersive'),
                  'aria-label': t('exitImmersive'),
                },
                h(MinimizeIcon, { size: 20 }),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'bs-icon-button',
                  onClick: toggleFullscreen,
                  'aria-pressed': isFullscreen,
                  title: isFullscreen ? t('exitFullscreen') : t('fullscreen'),
                  'aria-label': isFullscreen ? t('exitFullscreen') : t('fullscreen'),
                },
                isFullscreen ? h(MinimizeIcon, { size: 20 }) : h(FullscreenIcon, { size: 20 }),
              ),
            )
          : null,
      )
    }

    function ReaderState({ error, message, onRetry, retryLabel }) {
      return h(
        'div',
        { className: error ? 'bs-reader-state bs-reader-state-error' : 'bs-reader-state' },
        error ? h(AlertIcon, { size: 22 }) : h(Spinner),
        h('div', null, message),
        error && onRetry
          ? h('button', { type: 'button', className: 'bs-button', onClick: onRetry }, retryLabel)
          : null,
      )
    }

    // ----- [hooks:theme] -----
    // Repaint the reading palette when DSH switches theme.

    function useThemeTick() {
      const [tick, setTick] = useState(0)
      useEffect(() => {
        if (typeof MutationObserver === 'undefined') return undefined
        const observer = new MutationObserver(() => setTick((value) => value + 1))
        // DSH toggles the dark palette attribute on the body and the resolved
        // color-scheme on the root; custom themes may also repaint root styles.
        if (document.body) observer.observe(document.body, { attributes: true, attributeFilter: ['data-ds-dark-theme', 'style', 'class'] })
        const root = document.documentElement
        if (root) observer.observe(root, { attributes: true, attributeFilter: ['style', 'data-theme', 'class'] })
        const media = typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)')
        const changed = () => setTick(value => value + 1)
        media?.addEventListener?.('change', changed)
        return () => {
          observer.disconnect()
          media?.removeEventListener?.('change', changed)
        }
      }, [])
      return tick
    }

    // ===== [frame] =====
    // Reading-frame primitives: palette painting, paged columns and page
    // metrics shared by the EPUB and PDF readers.

    function paintFrame(documentNode, settings, palette) {
      if (!documentNode || !documentNode.documentElement) return
      const margins = pageMargins(settings.pageMargin)
      const root = documentNode.documentElement
      root.style.setProperty('--bb-font-family', readingFonts ? readingFonts.fontStack(settings) : READER_FONTS[settings.fontFamily] || READER_FONTS.serif)
      if (settings.fontName || (settings.fontFamily && settings.fontFamily !== 'publisher')) {
        root.style.setProperty('--bb-prose-font', root.style.getPropertyValue('--bb-font-family'))
        root.classList.add('bb-custom-font')
      } else {
        root.style.removeProperty('--bb-prose-font')
        root.classList.remove('bb-custom-font')
      }
      root.classList.toggle('bb-custom-weight', Boolean(settings.fontWeight))
      root.classList.toggle('bb-custom-italic', settings.fontStyle === 'italic')
      root.classList.toggle('bb-custom-leading', Boolean(settings.lineHeight && settings.lineHeight !== DEFAULT_READING_SETTINGS.lineHeight))
      root.style.setProperty('--bb-font-weight', settings.fontWeight ? String(settings.fontWeight) : 'normal')
      root.style.setProperty('--bb-font-style', settings.fontStyle === 'italic' ? 'italic' : 'normal')
      root.style.setProperty('--bb-font-size', `${Math.min(30, Math.max(12, Math.round(settings.fontSize || 19)))}px`)
      root.style.setProperty('--bb-line-height', String(Math.min(2.5, Math.max(1.2, settings.lineHeight || 1.85))))
      root.style.setProperty('--bb-max-width', margins.maxWidth)
      root.style.setProperty('--bb-padding-x', margins.scrollX)
      root.style.setProperty('--bb-padding-y', margins.scrollY)
      root.style.setProperty('--bb-page-pad-x', margins.pageX)
      root.style.setProperty('--bb-page-pad-y', margins.pageY)
      paintFrameColors(documentNode, palette)
    }

    function paintFrameColors(documentNode, palette) {
      const root = documentNode.documentElement
      const body = documentNode.body
      root.style.setProperty('--bb-fg', palette.fg)
      root.style.setProperty('--bb-muted', palette.muted)
      root.style.setProperty('--bb-border', palette.border)
      root.style.setProperty('--bb-accent', palette.accent)
      root.style.setProperty('--bb-code-bg', palette.codeBg)
      root.style.setProperty('--bb-bg', palette.bg)
      root.style.setProperty('--bb-scheme', palette.scheme)
      root.style.background = palette.bg
      if (body) body.style.background = palette.bg
    }

    // ===== [reader] =====
    // PDF reader: page rendering, zoom/fit modes, bookmarks and read-aloud page
    // batches.

    function PdfPage({ pdfDocument, pageNumber, pageWidth, zoom, t }) {
      const holderRef = useRef(null)
      const canvasRef = useRef(null)
      const taskRef = useRef(null)
      const [visible, setVisible] = useState(false)
      const [state, setState] = useState('idle')

      useEffect(() => {
        const node = holderRef.current
        if (node === null || typeof IntersectionObserver === 'undefined') {
          setVisible(true)
          return undefined
        }
        const observer = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.isIntersecting) {
                setVisible(true)
                observer.disconnect()
                return
              }
            }
          },
          { rootMargin: '900px 0px' },
        )
        observer.observe(node)
        return () => observer.disconnect()
      }, [])

      useEffect(() => {
        if (!visible || !pdfDocument || pageWidth <= 0) return undefined
        let cancelled = false
        // Serialize renders on this canvas: a width or zoom change cancels the
        // previous task, and the next one waits for that cancellation to settle
        // before calling render() again. PDF.js refuses two live renders on one
        // canvas.
        const previous = taskRef.current
        setState('rendering')
        ;(async () => {
          if (previous !== null) {
            try {
              await previous.promise
            } catch {
              // A canceled render rejects; the canvas is free afterwards.
            }
          }
          if (cancelled) return
          try {
            const page = await pdfDocument.getPage(pageNumber)
            if (cancelled) return
            const baseViewport = page.getViewport({ scale: 1 })
            const cssWidth = Math.max(1, Math.round(pageWidth * zoom))
            const ratio = Math.min(2.5, Math.max(1, window.devicePixelRatio || 1))
            const viewport = page.getViewport({ scale: (cssWidth / baseViewport.width) * ratio })
            const canvas = canvasRef.current
            if (canvas === null || cancelled) return
            canvas.width = Math.max(1, Math.floor(viewport.width))
            canvas.height = Math.max(1, Math.floor(viewport.height))
            canvas.style.width = `${cssWidth}px`
            canvas.style.height = 'auto'
            const context = canvas.getContext('2d', { alpha: false })
            if (context === null) throw new Error('canvas is unavailable')
            const task = page.render({ canvasContext: context, viewport, intent: 'display' })
            taskRef.current = task
            await task.promise
            if (!cancelled) setState('ready')
          } catch (error) {
            if (!cancelled && error && error.name !== 'RenderingCancelledException') {
              setState('error')
              console.error('bookshelf: PDF page failed', error)
            }
          }
        })()
        return () => {
          cancelled = true
          const current = taskRef.current
          if (current !== null) {
            try {
              current.cancel()
            } catch {
              // Rendering already settled.
            }
          }
        }
      }, [visible, pdfDocument, pageNumber, pageWidth, zoom])

      const renderedWidth = pageWidth > 0 ? Math.round(pageWidth * zoom) : 240
      return h(
        'div',
        {
          ref: holderRef,
          className: 'bs-pdf-page',
          'data-page-number': pageNumber,
          style: {
            width: `${renderedWidth}px`,
            minHeight: state === 'ready' ? 0 : Math.round(renderedWidth * 1.33),
          },
        },
        h('canvas', {
          ref: canvasRef,
          className: 'bs-pdf-canvas',
          style: { opacity: state === 'ready' ? 1 : 0 },
          'aria-label': t('pageLabel', { number: pageNumber }),
        }),
        state !== 'ready'
          ? h('div', { className: 'bs-pdf-placeholder' }, state === 'error' ? t('pageFailed') : h(Spinner, { small: true }))
          : null,
      )
    }

    const PDF_COLOR_MODES = { auto: true, original: true }

    function PdfReader({ t, book, readerTheme, setReaderTheme, onBack }) {
      const [settingsOpen, setSettingsOpen] = useState(false)
      const [pdfColors, setPdfColors] = useAppearance('pdfColors', PDF_COLOR_MODES)
      const tick = useThemeTick()
      const scheme = useMemo(() => readingPalette(readerTheme).scheme, [readerTheme, tick])
      // Composite on screen only, leaving PDF.js canvases and zoom untouched.
      const tint = pdfColors === 'original' || readerTheme === 'white' ? undefined : scheme
      const base = useMemo(() => transportBase(), [])
      const readerState = useReaderState(base, book)
      const [status, setStatus] = useState('loading')
      const [error, setError] = useState('')
      const [pdfDocument, setPdfDocument] = useState(null)
      const [width, setWidth] = useState(0)
      const [height, setHeight] = useState(0)
      const [zoom, setZoom] = useState(1)
      const [fitMode, setFitMode] = useState('width')
      const [viewMode, setViewMode] = useState('continuous')
      const [pageAspect, setPageAspect] = useState(0)
      const [currentPage, setCurrentPage] = useState(1)
      const [attempt, setAttempt] = useState(0)
      const [bookmarksOpen, setBookmarksOpen] = useState(false)
      const scrollRef = useRef(null)
      const observerRef = useRef(null)
      const frameRef = useRef(0)
      const currentPageRef = useRef(1)
      const pdfDocumentRef = useRef(null)
      const restoringRef = useRef(true)
      const pdfReadyRef = useRef(false)
      const restoreTimerRef = useRef(0)
      const jumpTimerRef = useRef(0)

      useEffect(() => {
        currentPageRef.current = currentPage
      }, [currentPage])

      useEffect(() => {
        pdfDocumentRef.current = pdfDocument
        pdfReadyRef.current = pdfDocument !== null && status === 'ready'
      }, [pdfDocument, status])

      const savePdfProgress = useCallback(
        (page, immediate = false) => {
          const document = pdfDocumentRef.current
          if (document === null || !readerState.loaded) return
          const safePage = Math.min(document.numPages, Math.max(1, Number.isFinite(page) ? page : 1))
          readerState.save(
            {
              progress: {
                format: 'pdf',
                page: safePage,
                percent: safePage / document.numPages,
                updatedAt: Date.now(),
              },
            },
            immediate,
          )
        },
        [readerState.loaded, readerState.save],
      )

      const exitReader = useCallback(
        (percent) => onBack(typeof percent === 'number' ? percent : null, readerState.flush),
        [onBack, readerState.flush],
      )

      const savePdfSettings = useCallback(
        (patch) => {
          if (!readerState.loaded) return
          const current = readerState.stateRef.current && readerState.stateRef.current.settings
          readerState.save({
            settings: {
              ...(current && typeof current === 'object' && !Array.isArray(current) ? current : {}),
              ...patch,
            },
          })
        },
        [readerState.loaded, readerState.save],
      )

      const scrollToPage = useCallback((page) => {
        const node = scrollRef.current
        const document = pdfDocumentRef.current
        if (node === null) return
        const safePage = document ? Math.min(document.numPages, Math.max(1, page)) : Math.max(1, page)
        const target = node.querySelector(`[data-page-number="${safePage}"]`)
        if (target !== null) {
          const top = target.getBoundingClientRect().top - node.getBoundingClientRect().top + node.scrollTop
          node.scrollTop = Math.max(0, top - 20)
        }
        currentPageRef.current = safePage
        setCurrentPage(safePage)
      }, [])

      useEffect(() => {
        if (!readerState.loaded) return undefined
        let cancelled = false
        const controller = new AbortController()
        let pdfjs = null
        let loadingTask = null
        let pdfWorker = null
        const releaseWorker = () => {
          releasePdfWorker(pdfjs, pdfWorker)
          pdfWorker = null
        }
        const dispose = () => {
          if (cancelled) return
          cancelled = true
          controller.abort()
          if (loadingTask) void loadingTask.destroy().catch(() => undefined).finally(releaseWorker)
          else releaseWorker()
        }
        const fail = failure => {
          if (cancelled) return
          pdfReadyRef.current = false
          pdfDocumentRef.current = null
          setPdfDocument(null)
          setError(failure instanceof Error ? failure.message : String(failure))
          setStatus('error')
          dispose()
        }
        pdfReadyRef.current = false
        restoringRef.current = true
        setStatus('loading')
        setError('')
        setPdfDocument(null)
        setCurrentPage(1)
        setPageAspect(0)
        ;(async () => {
          try {
            const [pdfjsModule, source] = await Promise.all([
              loadPdfjs(base), loadClientLib(base, 'pdf-source'), preloadClientLibs(base, ['text-index']),
            ])
            if (cancelled) return
            pdfjs = pdfjsModule
            const input = await source.loadPdfSource(pdfjs, resourceUrl(base, `${API_ROOT}/books/${book.id}/file`), controller, fail)
            if (cancelled) return
            pdfWorker = await createPdfWorker(pdfjs, base)
            if (cancelled) {
              releaseWorker()
              return
            }
            loadingTask = pdfjs.getDocument({
              ...input,
              cMapUrl: absoluteServiceUrl(base, `${ASSET_ROOT}/cmaps/`),
              cMapPacked: true,
              standardFontDataUrl: absoluteServiceUrl(base, `${ASSET_ROOT}/standard_fonts/`),
              wasmUrl: absoluteServiceUrl(base, `${ASSET_ROOT}/wasm/`),
              isEvalSupported: false,
            })
            const document = await loadingTask.promise
            if (cancelled) return
            const storedSettings = readerState.stateRef.current && readerState.stateRef.current.settings
            if (storedSettings && typeof storedSettings === 'object') {
              if (storedSettings.pdfFit === 'page' || storedSettings.pdfFit === 'width' || storedSettings.pdfFit === 'custom') {
                setFitMode(storedSettings.pdfFit)
              }
              if (Number.isFinite(storedSettings.pdfZoom)) {
                setZoom(Math.min(3, Math.max(0.5, Math.round(storedSettings.pdfZoom * 100) / 100)))
              }
              if (storedSettings.pdfView === 'single' || storedSettings.pdfView === 'continuous') {
                setViewMode(storedSettings.pdfView)
              }
            }
            const saved = readerState.stateRef.current && readerState.stateRef.current.progress
            const savedPage =
              saved && saved.format === 'pdf' && Number.isInteger(saved.page) ? Math.min(document.numPages, Math.max(1, saved.page)) : 1
            restoringRef.current = true
            currentPageRef.current = savedPage
            setCurrentPage(savedPage)
            pdfDocumentRef.current = document
            setPdfDocument(document)
            setStatus('ready')
          } catch (failure) {
            fail(failure)
          }
        })()
        return dispose
      }, [readerState.loaded, base, book.id, attempt, t])

      useEffect(
        () => () => {
          if (pdfReadyRef.current) savePdfProgress(currentPageRef.current, true)
        },
        [savePdfProgress],
      )

      useEffect(() => {
        if (status !== 'ready' || pdfDocument === null) return undefined
        let cancelled = false
        ;(async () => {
          try {
            const page = await pdfDocument.getPage(currentPage)
            if (cancelled) return
            const viewport = page.getViewport({ scale: 1 })
            if (viewport.width > 0) setPageAspect(viewport.height / viewport.width)
          } catch {
            // Keep the fallback aspect ratio.
          }
        })()
        return () => {
          cancelled = true
        }
      }, [status, pdfDocument, currentPage])

      useEffect(() => {
        if (status !== 'ready' || pdfDocument === null || restoringRef.current) return
        savePdfProgress(currentPage)
      }, [currentPage, status, pdfDocument, savePdfProgress])

      useLayoutEffect(() => {
        if (status !== 'ready') return undefined
        const node = scrollRef.current
        if (node === null) return undefined
        const measure = () => {
          const nextWidth = Number(node.clientWidth)
          const nextHeight = Number(node.clientHeight)
          setWidth(Number.isFinite(nextWidth) && nextWidth > 0 ? nextWidth : 0)
          setHeight(Number.isFinite(nextHeight) && nextHeight > 0 ? nextHeight : 0)
        }
        if (typeof ResizeObserver === 'undefined') {
          measure()
          return undefined
        }
        observerRef.current = new ResizeObserver(measure)
        observerRef.current.observe(node)
        measure()
        return () => {
          if (observerRef.current !== null) {
            observerRef.current.disconnect()
            observerRef.current = null
          }
        }
      }, [status])

      const pageWidth = Number.isFinite(width) && width > 0 ? Math.max(240, width - 48) : 0
      const aspect = pageAspect > 0 ? pageAspect : 1.414
      const availablePageHeight = Math.max(120, height - 104)
      const fitPageZoom = pageWidth > 0 ? Math.max(0.1, Math.min(1, availablePageHeight / (pageWidth * aspect))) : 1
      const effectiveZoom = fitMode === 'page' ? fitPageZoom : fitMode === 'width' ? 1 : zoom
      const applyZoomStep = (delta) => {
        const base = fitMode === 'custom' ? zoom : effectiveZoom
        const next = Math.min(3, Math.max(0.5, Math.round((base + delta) * 100) / 100))
        setZoom(next)
        setFitMode('custom')
        savePdfSettings({ pdfFit: 'custom', pdfZoom: next })
      }
      const applyFitMode = (mode) => {
        setFitMode(mode)
        savePdfSettings({ pdfFit: mode })
      }
      const toggleViewMode = () => {
        const next = viewMode === 'single' ? 'continuous' : 'single'
        // Inserting preceding pages can emit a scroll before passive effects.
        // Protect the selected page before changing the DOM.
        restoringRef.current = true
        setViewMode(next)
        savePdfSettings({ pdfView: next })
      }
      const percent = pdfDocument ? Math.min(1, Math.max(0, currentPage / pdfDocument.numPages)) : 0

      useLayoutEffect(() => {
        if (status !== 'ready' || pdfDocument === null) return undefined
        // Capture once, before layout-generated scroll events can replace it.
        const target = Math.min(pdfDocument.numPages, Math.max(1, currentPageRef.current))
        restoringRef.current = true
        if (frameRef.current !== 0) {
          cancelAnimationFrame(frameRef.current)
          frameRef.current = 0
        }
        clearTimeout(jumpTimerRef.current)
        jumpTimerRef.current = 0
        restoreTimerRef.current = setTimeout(() => {
          scrollToPage(target)
          restoreTimerRef.current = setTimeout(() => {
            restoreTimerRef.current = 0
            scrollToPage(target)
            restoringRef.current = false
            savePdfProgress(target)
          }, 180)
        }, 100)
        return () => {
          clearTimeout(restoreTimerRef.current)
          restoreTimerRef.current = 0
        }
      }, [effectiveZoom, fitMode, viewMode, width, height, status, pdfDocument, scrollToPage, savePdfProgress])

      const onScroll = useCallback(() => {
        if (viewMode === 'single' || restoringRef.current) return
        if (frameRef.current !== 0) return
        frameRef.current = requestAnimationFrame(() => {
          frameRef.current = 0
          const node = scrollRef.current
          if (node === null || restoringRef.current) return
          const rootTop = node.getBoundingClientRect().top
          const pages = node.querySelectorAll('[data-page-number]')
          let current = 1
          for (const page of pages) {
            const top = page.getBoundingClientRect().top - rootTop
            if (top <= 140) current = Number(page.dataset.pageNumber) || current
            else break
          }
          currentPageRef.current = current
          setCurrentPage((value) => (value === current ? value : current))
        })
      }, [viewMode])

      useEffect(
        () => () => {
          if (frameRef.current !== 0) cancelAnimationFrame(frameRef.current)
          clearTimeout(restoreTimerRef.current)
          clearTimeout(jumpTimerRef.current)
          jumpTimerRef.current = 0
        },
        [],
      )

      const bookmarks = readerState.state && Array.isArray(readerState.state.bookmarks) ? readerState.state.bookmarks : []
      const currentBookmark = bookmarks.find((bookmark) => bookmark.format === 'pdf' && bookmark.page === currentPage)

      const toggleBookmark = useCallback(() => {
        if (pdfDocument === null) return
        if (currentBookmark) {
          readerState.editMark('bookmarks', currentBookmark.id)
          return
        }
        const bookmarkPercent = Math.min(1, Math.max(0, currentPage / pdfDocument.numPages))
        const bookmark = {
          id: newBookmarkId(),
          label: `${t('pageLabel', { number: currentPage })} · ${Math.round(bookmarkPercent * 100)}%`,
          format: 'pdf',
          page: currentPage,
          percent: bookmarkPercent,
          createdAt: Date.now(),
        }
        readerState.editMark('bookmarks', bookmark.id, bookmark)
        setBookmarksOpen(true)
      }, [currentBookmark, currentPage, pdfDocument, readerState.editMark, t])

      const jumpToPage = useCallback(
        (page) => {
          const document = pdfDocumentRef.current
          if (document === null) return
          const safePage = Math.min(document.numPages, Math.max(1, page))
          // A page chosen by the reader supersedes an in-flight layout restore.
          clearTimeout(restoreTimerRef.current)
          restoreTimerRef.current = 0
          restoringRef.current = true
          currentPageRef.current = safePage
          setCurrentPage(safePage)
          savePdfProgress(safePage)
          requestAnimationFrame(() => {
            scrollToPage(safePage)
            if (jumpTimerRef.current !== 0) clearTimeout(jumpTimerRef.current)
            jumpTimerRef.current = setTimeout(() => {
              jumpTimerRef.current = 0
              restoringRef.current = false
            }, 120)
          })
        },
        [savePdfProgress, scrollToPage],
      )

      const onSeekProgress = useCallback(
        (value) => {
          if (pdfDocument === null) return
          const page = Math.min(pdfDocument.numPages, Math.max(1, Math.ceil(value * pdfDocument.numPages)))
          jumpToPage(page)
        },
        [jumpToPage, pdfDocument],
      )

      const wheelBurst = useRef(null)
      useEffect(() => {
        if (status !== 'ready' || !pdfDocument) return
        const turn = direction => jumpToPage(currentPageRef.current + direction)
        const onKeyDown = event => pageShortcut(event, turn)
        const unbind = viewMode === 'single' && scrollRef.current ? bindPageGestures(scrollRef.current, wheelBurst, turn) : null
        window.addEventListener('keydown', onKeyDown)
        return () => {
          window.removeEventListener('keydown', onKeyDown)
          unbind?.()
        }
      }, [status, pdfDocument, jumpToPage, viewMode])

      const controls = []
      controls.push(
        h(
          'button',
          {
            key: 'bookmark',
            type: 'button',
            className: 'bs-icon-button',
            onClick: toggleBookmark,
            'aria-pressed': Boolean(currentBookmark),
            disabled: status !== 'ready',
            title: currentBookmark ? t('removeBookmark') : t('addBookmark'),
            'aria-label': currentBookmark ? t('removeBookmark') : t('addBookmark'),
          },
          h(BookmarkIcon, { size: 21, filled: Boolean(currentBookmark) }),
        ),
      )
      const navigationToggle = h('button', {
        type: 'button', className: 'bs-icon-button',
        'data-panel': 'bookmarks',
        onClick: () => { setSettingsOpen(false); setBookmarksOpen(value => !value) },
        'aria-expanded': bookmarksOpen, 'aria-pressed': bookmarksOpen,
        title: t('bookmarksTab'), 'aria-label': t('bookmarksTab'),
      }, h(ListIcon, { size: 23 }))
      controls.push(h('span', { key: 'div0', className: 'bs-divider' }))
      controls.push(
        h(
          'div',
          { key: 'zoom', className: 'bs-pdf-tools', style: { display: 'flex', alignItems: 'center', gap: 2 } },
          h(
            'button',
            {
              type: 'button',
              className: 'bs-icon-button',
              onClick: () => applyZoomStep(-0.25),
              disabled: effectiveZoom <= 0.5,
              title: t('zoomOut'),
              'aria-label': t('zoomOut'),
            },
            h(ZoomOutIcon, { size: 23 }),
          ),
          h('span', { className: 'bs-control-label' }, `${Math.round(effectiveZoom * 100)}%`),
          h(
            'button',
            {
              type: 'button',
              className: 'bs-icon-button',
              onClick: () => applyZoomStep(0.25),
              disabled: effectiveZoom >= 3,
              title: t('zoomIn'),
              'aria-label': t('zoomIn'),
            },
            h(ZoomInIcon, { size: 23 }),
          ),
        ),
      )
      controls.push(
        h(
          'button',
          {
            key: 'view-mode',
            type: 'button',
            className: 'bs-text-button',
            onClick: toggleViewMode,
            'aria-pressed': viewMode === 'single',
            title: t('pdfViewMode'),
          },
          viewMode === 'single' ? t('pdfContinuous') : t('pdfSingle'),
        ),
      )

      controls.push(h('button', {
        key: 'settings', type: 'button', className: 'bs-icon-button',
        'data-panel': 'settings',
        onClick: () => { setBookmarksOpen(false); setSettingsOpen(value => !value) },
        'aria-expanded': settingsOpen, 'aria-pressed': settingsOpen,
        title: t('readingSettings'), 'aria-label': t('readingSettings'),
      }, h(SettingsIcon)))

      const pages = []
      if (pdfDocument !== null && status === 'ready') {
        const pageNumbers =
          viewMode === 'single'
            ? [Math.min(pdfDocument.numPages, Math.max(1, currentPage))]
            : Array.from({ length: pdfDocument.numPages }, (_, index) => index + 1)
        for (const number of pageNumbers) {
          pages.push(
            h(PdfPage, {
              key: number,
              pdfDocument,
              pageNumber: number,
              pageWidth,
              zoom: effectiveZoom,
              t,
            }),
          )
        }
      }

      useEffect(() => {
        if (!bookmarksOpen) return
        const dismiss = event => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          setBookmarksOpen(false)
        }
        document.addEventListener('keydown', dismiss)
        return () => document.removeEventListener('keydown', dismiss)
      }, [bookmarksOpen])

      const bookmarksPanel = bookmarksOpen
        ? h(
            'div',
            { className: 'bs-bookmarks-panel', role: 'dialog', 'aria-label': t('bookmarksTab') },
            h(
              'div',
              { className: 'bs-bookmarks-panel-title' },
              h('span', null, `${t('bookmarksTab')}${bookmarks.length > 0 ? ` (${bookmarks.length})` : ''}`),
              h(
                'button',
                { type: 'button', className: 'bs-icon-button', onClick: () => setBookmarksOpen(false), title: t('dismiss'), 'aria-label': t('dismiss') },
                h(CloseIcon),
              ),
            ),
            h(BookmarksList, {
              t,
              bookmarks,
              onSelect: (bookmark) => {
                setBookmarksOpen(false)
                jumpToPage(bookmark.page || 1)
              },
              onDelete: (bookmark) => readerState.editMark('bookmarks', bookmark.id),
            }),
          )
        : null

      const [speechLanguage, setSpeechLanguage] = useState('')
      const readAloud = useReadAloud({ base, t, language: speechLanguage })

      const createSpeechDriver = useCallback(() => {
        const pdfDocument = pdfDocumentRef.current
        if (pdfDocument === null) return null
        const total = pdfDocument.numPages
        const modulePromise = loadTtsSentences(base)
        // The reader awaited preloadClientLibs() before opening, so the text
        // index module object is available synchronously here.
        const textIndex = clientLib('text-index')
        // A PDF rarely declares a language: read the first page and detect it.
        void (async () => {
          try {
            if (textIndex === null) return
            const firstPage = await pdfDocument.getPage(Math.min(total, Math.max(1, currentPageRef.current)))
            const detected = detectSpeechLanguage(textIndex.joinPdfItems((await firstPage.getTextContent()).items))
            if (detected !== '') {
              readAloud.setLanguage(detected)
              setSpeechLanguage(detected)
            }
          } catch {
            // Detection is best effort; the provider default voice still works.
          }
        })()
        const batchForPage = async (page) => {
          const module = await modulePromise
          if (textIndex === null) throw new Error(t('ttsFailed'))
          const pdfPage = await pdfDocument.getPage(page)
          const content = await pdfPage.getTextContent()
          const sentences = module.splitSentences(textIndex.joinPdfItems(content.items))
          return sentences.map((text) => ({
            text,
            enter: async () => {
              if (currentPageRef.current === page) return
              scrollToPage(page)
              await new Promise((resolve) => setTimeout(resolve, 60))
            },
          }))
        }
        return {
          current: () => batchForPage(Math.min(total, Math.max(1, currentPageRef.current))),
          advance: async () => {
            const next = currentPageRef.current + 1
            if (next > total) return null
            // Re-check the live document: it may have been replaced by a reload.
            if (pdfDocumentRef.current !== pdfDocument) return null
            return batchForPage(next)
          },
        }
      }, [base, readAloud, scrollToPage, t])

      const startReadAloud = useCallback(() => {
        const driver = createSpeechDriver()
        if (driver !== null) void readAloud.start(driver)
      }, [createSpeechDriver, readAloud])

      const previewReadAloud = useCallback(() => {
        const driver = createSpeechDriver()
        if (driver !== null) void readAloud.preview(driver)
      }, [createSpeechDriver, readAloud])

      return h(
        ReaderShell,
        {
          t,
          base,
          book,
          readerTheme,
          onBack: exitReader,
          readerState,
          controls,
          navigationToggle,
          dismissTools: () => { setBookmarksOpen(false); setSettingsOpen(false) },
          pagination: pdfDocument && {
            current: currentPage, total: pdfDocument.numPages,
            label: t('pageOf', { current: currentPage, total: pdfDocument.numPages }),
            first: currentPage <= 1, last: currentPage >= pdfDocument.numPages,
            turn: direction => jumpToPage(currentPageRef.current + direction), jump: jumpToPage,
          },
          state: status === 'ready' && pdfDocument ? t('pdfPages', { total: pdfDocument.numPages }) : undefined,
          progress: status === 'ready' && pdfDocument ? { percent, onSeek: onSeekProgress } : undefined,
          speech: { readAloud, start: startReadAloud, preview: previewReadAloud },
        },
        status === 'loading'
          ? h(ReaderState, { message: t('rendering') })
          : status === 'error'
            ? h(ReaderState, {
                error: true,
                message: t('openFailed', { message: error }),
                onRetry: () => setAttempt((value) => value + 1),
                retryLabel: t('retry'),
              })
            : h(
                React.Fragment,
                null,
                h(
                  'div',
                  { ref: scrollRef, className: 'bs-pdf-scroll', 'data-tint': tint, 'data-mode': viewMode, 'data-swipe': effectiveZoom <= 1, onScroll },
                  h('div', { className: 'bs-pdf-pages' }, pages),
                ),
                bookmarksOpen && h('div', { className: 'bs-popover-backdrop', onClick: () => setBookmarksOpen(false) }),
                bookmarksPanel,
                settingsOpen ? h(ReaderSettingsPopover, {
                  t, readerTheme, setReaderTheme, onClose: () => setSettingsOpen(false),
                },
                h('div', { className: 'bs-pdf-fit' },
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'bs-text-button',
                      onClick: () => applyFitMode('width'),
                      'aria-pressed': fitMode === 'width',
                      title: t('fitWidth'),
                    },
                    t('fitWidth'),
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'bs-text-button',
                      onClick: () => applyFitMode('page'),
                      'aria-pressed': fitMode === 'page',
                      title: t('fitPage'),
                    },
                    t('fitPage'),
                  ),
                ),
                h('label', { className: 'bs-setting-toggle' },
                  h('input', { type: 'checkbox', checked: pdfColors === 'original', onChange: event => setPdfColors(event.target.checked ? 'original' : 'auto') }),
                  t('pdfOriginalColors'))) : null,
              ),
      )
    }

    // ----- [frame:epub] -----
    // Scroll-frame helper for the EPUB reader.

    // ----- [chrome:dialog] -----
    // "Discuss this page" handoff dialog.

    const PAGE_ONLY = Object.freeze({ wholeBook: false, knowledge: false, web: false })
    const SCOPE_LABELS = { wholeBook: 'discussionBook', knowledge: 'discussionKnowledge', web: 'discussionWeb' }
    const scopeKey = id => 'bookshelf.discussion.scope.v1.' + id
    function readDiscussionScope(id) {
      if (!id) return PAGE_ONLY
      try {
        const data = JSON.parse(localStorage.getItem(scopeKey(id)))
        return Object.freeze({ wholeBook: data?.wholeBook === true, knowledge: data?.knowledge === true, web: data?.web === true })
      } catch { return PAGE_ONLY }
    }

    function scopeLabel(t, scope) {
      return Object.keys(SCOPE_LABELS).filter(key => scope[key]).map(key => t(SCOPE_LABELS[key])).join(' · ') || t('discussionPageOnly')
    }

    function DiscussionScope({ t, preset, value, onChange, disabled }) {
      const [defaults, setDefaults] = useState(() => readDiscussionScope(preset))
      const [failed, setFailed] = useState(false)
      const scope = value || defaults
      const [open, setOpen] = useState(false)
      const change = next => {
        if (onChange) return onChange(next)
        try {
          localStorage.setItem(scopeKey(preset), JSON.stringify(next))
          setDefaults(next)
          setFailed(false)
        } catch { setFailed(true) }
      }
      return h('div', { className: 'bs-discussion-scope' },
        h('button', { type: 'button', disabled, 'aria-expanded': open, onClick: () => setOpen(!open) },
          t('discussionScope'), h('span', null, scopeLabel(t, scope)), h(ChevronDownIcon)),
        open ? h('div', null, Object.entries(SCOPE_LABELS).map(([key, label]) =>
          h('label', { key }, h('input', { type: 'checkbox', disabled, checked: scope[key],
            onChange: event => change({ ...scope, [key]: event.target.checked }) }), t(label)))) : null,
        failed ? h('p', { role: 'alert' }, t('discussionScopeFailed')) : null)
    }

    function workspaceName(item, choices) {
      const name = entry => (entry.title && entry.title !== entry.workspaceId && entry.title !== 'default-workspace' && entry.title !== entry.path && entry.title)
        || entry.path?.split(/[\\/]/).filter(Boolean).pop() || entry.workspaceId
      const label = name(item)
      if (!choices.some(other => other !== item && name(other) === label)) return label
      return item.path || item.workspaceId
    }

    // Resolve tokens above the reader's optional local palette. A live DSH
    // theme change should also repaint a dialog that is already open.
    function DiscussionBackdrop({ children, onClose }) {
      const tick = useThemeTick()
      const style = useMemo(() => {
        const host = getComputedStyle(document.body)
        const values = { colorScheme: dshPrefersDark() ? 'dark' : 'light', accentColor: 'var(--dsw-alias-brand-primary)' }
        for (const name of [...Object.values(DSH_ALIAS_PROBES), '--dsw-elevation-prominent',
          ...['bg-mask-1', 'bg-layer-1', 'label-primary-foreground', 'button-primary-fill', 'button-primary-hover',
            'border-l3', 'border-l4', 'state-business-primary', 'state-error-primary', 'interactive-bg-hover'].map(key => '--dsw-alias-' + key)]) {
          values[name] = host.getPropertyValue(name).trim() || 'initial'
        }
        return values
      }, [tick])
      return h('div', { className: 'bs-discussion-backdrop', style,
        onMouseDown: event => { if (event.target === event.currentTarget) onClose?.() } }, children)
    }

    // Capture coordinates count Unicode scalars, while the readable text
    // folds whitespace and inserts paragraph breaks. Align non-space scalars
    // so repeated passages are never located by their first string match.
    function passageRange(snapshot) {
      const first = snapshot.selection?.segments?.[0]
      if (!first || !snapshot.selection.text) return null
      const compact = text => text.replace(/\s/g, '')
      let before = ''
      for (const part of snapshot.segments) {
        if (part.end <= first.start) { before += part.text; continue }
        if (part.start > first.start) return null
        before += Array.from(part.text).slice(0, first.start - part.start).join('')
        break
      }
      const prefix = compact(before)
      const selected = compact(snapshot.selection.text)
      if (!selected || !compact(snapshot.text).startsWith(prefix + selected)) return null
      let offset = 0, count = 0, start = 0
      for (const char of snapshot.text) {
        if (!/\s/.test(char)) {
          if (count === prefix.length) start = offset
          count += char.length
          if (count === prefix.length + selected.length) return [start, offset + char.length]
        }
        offset += char.length
      }
      return null
    }

    function DiscussionText({ t, snapshot, preview = false, typography }) {
      const box = useRef(null)
      const range = useMemo(() => passageRange(snapshot), [snapshot])
      useLayoutEffect(() => {
        const node = box.current
        const mark = node.querySelector('mark')
        if (!mark) return
        const rect = mark.getBoundingClientRect()
        node.scrollTop += rect.top - node.getBoundingClientRect().top - Math.max(14, (node.clientHeight - rect.height) / 2)
      }, [snapshot.snapshotId])
      const { text } = snapshot
      const paragraphs = value => value.split(/(\n{2,})/).map((part, index) => index % 2
        ? h('span', { className: 'bsb-gap', key: index, 'aria-hidden': true }, part) : part)
      const content = range ? [paragraphs(text.slice(0, range[0])), h('mark', { key: 'focus' }, paragraphs(text.slice(...range))), paragraphs(text.slice(range[1]))] : paragraphs(text)
      return h('div', { ref: box, className: preview ? 'bs-discussion-preview' : 'bsb-body', tabIndex: 0, 'aria-label': t('discussionPreview') },
        !range && snapshot.selection?.text ? h('blockquote', { className: 'bsb-quote' }, snapshot.selection.text) : null,
        h('article', { className: 'bsb-segment', 'data-snapshot-id': snapshot.snapshotId,
          style: readingTypographyStyle(typography) }, content))
    }

    function DiscussionHeading({ snapshot, children }) {
      const detail = [snapshot.author, snapshot.chapterTitle].filter(Boolean).join(' · ')
      return h('header', { className: 'bsb-header' },
        h('div', { className: 'bsb-source' },
          h('h3', { className: 'bsb-title', title: snapshot.title }, snapshot.title),
          h('div', { className: 'bsb-meta', title: detail },
            detail && h('span', null, detail), snapshot.pageLabel && h('span', null, detail && ' · ', snapshot.pageLabel))), children)
    }

    function DiscussionType({ t, value, change, reset }) {
      const slider = (key, min, max, step, display) => h('label', { className: 'bsb-control' }, t(key),
        h('input', { type: 'range', min, max, step, value: value[key], 'aria-label': t(key),
          onChange: event => change({ ...value, [key]: Number(event.target.value) }) }), h('span', null, display))
      return h(React.Fragment, null,
        h('label', { className: 'bsb-control' }, t('fontFamily'),
          h('select', { value: value.fontFamily, onChange: event => change({ ...value, fontFamily: event.target.value }) },
            h('option', { value: 'serif' }, t('fontDefaultSerif')), h('option', { value: 'sans' }, t('fontDefaultSans')),
            h('option', { value: 'mono' }, t('fontDefaultMono')))),
        slider('fontSize', 12, 30, 1, value.fontSize),
        slider('lineHeight', 1.2, 2.5, 0.05, value.lineHeight.toFixed(2)),
        h('button', { type: 'button', onClick: reset }, t('restoreTypography')))
    }

    function DiscussionPage({ t, saved, navigate, choose, library, loading, error }) {
      const original = saved?.typography || { fontFamily: 'serif', fontSize: 17, lineHeight: 1.7 }
      const [typography, setTypography] = useState(original)
      const [panel, setPanel] = useState('')
      const [notice, setNotice] = useState('')
      const tools = useRef(null)
      const trigger = useRef(null)
      useLayoutEffect(() => {
        if (panel) tools.current?.querySelector('.bsb-pop button, .bsb-pop select')?.focus({ preventScroll: true })
      }, [panel])
      const close = () => { setPanel(''); trigger.current?.focus() }
      useEffect(() => {
        if (!panel) return
        const dismiss = event => { if (!tools.current?.contains(event.target)) setPanel('') }
        document.addEventListener('pointerdown', dismiss, true)
        document.addEventListener('focusin', dismiss, true)
        return () => {
          document.removeEventListener('pointerdown', dismiss, true)
          document.removeEventListener('focusin', dismiss, true)
        }
      }, [panel])
      useEffect(() => {
        if (!notice) return
        const timer = setTimeout(() => setNotice(''), 2200)
        return () => clearTimeout(timer)
      }, [notice])
      const copy = async text => {
        close()
        try {
          const clipboard = clientLib('clipboard') || await loadClientLib(transportBase(), 'clipboard')
          setNotice(await clipboard.writeClipboard(text) ? 'sidebarCopied' : 'sidebarCopyFailed')
        } catch { setNotice('sidebarCopyFailed') }
      }
      const tool = (key, icon) => h('button', { type: 'button', title: t(key), 'aria-label': t(key), 'aria-expanded': panel === key,
        onClick: event => { trigger.current = event.currentTarget; setPanel(panel === key ? '' : key) } }, icon)
      const heading = saved && h(DiscussionHeading, { snapshot: saved },
        h('div', { className: 'bsb-tools', ref: tools, onKeyDown: event => {
          if (panel && event.key === 'Escape' && !event.isComposing) { event.preventDefault(); event.stopPropagation(); close() }
        } },
        tool('readingSettings', 'Aa'), tool('sidebarMore', h(MoreIcon, { size: 19 })),
        panel && h('div', { className: 'bsb-pop', role: 'group', 'aria-label': t(panel) },
          panel === 'readingSettings'
            ? h(DiscussionType, { t, value: typography, change: setTypography, reset: () => setTypography(original) })
            : h(React.Fragment, null,
                saved.selection?.text && h('button', { type: 'button', onClick: () => copy(saved.selection.text) }, t('sidebarCopySelection')),
                h('button', { type: 'button', onClick: () => copy(saved.text) }, t('sidebarCopy')),
                h('div', { className: 'bsb-info' },
                  h('strong', null, saved.title), [saved.author, saved.chapterTitle, saved.pageLabel].filter(Boolean).join(' · '),
                  h('div', null, t('sidebarCaptured'), ' · ', new Date(saved.capturedAt).toLocaleString()),
                  saved.scope && h('div', null, t('discussionScope'), ' · ', scopeLabel(t, saved.scope)),
                  h('div', null, t('sidebarFixed'), ' ', t('sidebarPartial')),
                  saved.selection?.truncated && h('div', null, t('sidebarSelectionPartial')))))))
      return h('section', { className: 'bsb-reader', 'aria-label': t('sidebarTitle') },
        h('style', null, SIDEBAR_CSS),
        heading,
        saved ? h(DiscussionText, { t, snapshot: saved, typography })
          : h('div', { className: 'bsb-body bsb-empty' },
              h(BookIcon, { size: 32 }), h('strong', null, t('sidebarEmpty')),
              h('p', null, t('sidebarGuidance')),
              h('button', { type: 'button', onClick: () => navigate() }, t('sidebarShelf')),
              !library ? h('button', { type: 'button', onClick: choose, disabled: loading }, t(loading ? 'sidebarLoading' : 'sidebarChoose'))
                : h('div', { className: 'bsb-picker' }, !library.length && t('sidebarNoBooks'),
                    library.map(book => h('button', { key: book.id, type: 'button', onClick: () => navigate(book.id) }, book.title || book.name)))),
        (saved || error) && h('footer', { className: 'bsb-footer' },
          h('span', { role: error ? 'alert' : 'status' }, error || t(notice || (saved.truncated ? 'sidebarTruncated'
            : saved.coverage?.status === 'partial' ? 'discussionPartial' : 'sidebarSaved'))),
          saved && h('button', { type: 'button', onClick: () => navigate(saved.bookId) }, h(BookIcon, { size: 15 }), t('sidebarResume'))))
    }

    function DiscussionDialog({ t, discussion, workspaces, snapshot, captureError, onClose, preferredWorkspaceId, startError, initialCompleted }) {
      const dialogRef = useRef(null)
      const mountedRef = useRef(true)
      const choices = Array.isArray(workspaces) ? workspaces.filter(item => item && typeof item.workspaceId === 'string') : []
      const [workspaceId, setWorkspaceId] = useState(() => choices.some(item => item.workspaceId === preferredWorkspaceId) ? preferredWorkspaceId : '')
      const [ready, setReady] = useState(Boolean(discussion && discussion.bridge))
      const [error, setError] = useState(startError || '')
      const [completed, setCompleted] = useState(Boolean(initialCompleted))
      const [scope, setScope] = useState(snapshot?.scope || PAGE_ONLY)
      const [, refresh] = useState(0)
      useEffect(() => {
        mountedRef.current = true
        const previous = document.activeElement
        dialogRef.current?.focus()
        const unsubscribe = discussion?.subscribe(() => refresh(value => value + 1))
        if (discussion) discussion.load().then(() => {
          if (mountedRef.current) setReady(true)
        }, failure => {
          if (mountedRef.current) setError(failure instanceof Error ? failure.message : String(failure))
        })
        else setError(t('discussionUnavailable'))
        return () => {
          mountedRef.current = false
          unsubscribe?.()
          if (previous && previous.isConnected && typeof previous.focus === 'function') previous.focus()
        }
      }, [discussion, t])
      const pending = discussion?.bridge?.pending
      const captured = pending?.snapshot || snapshot
      const busy = Boolean(discussion?.running)
      const selectedWorkspace = choices.find(item => item.workspaceId === (pending?.workspaceId || workspaceId))
      const hasText = Boolean(captured?.text?.trim())
      const visibleError = error || (!pending ? captureError : '')
      const start = async () => {
        if (!ready || busy || completed || !hasText || (!pending && (!selectedWorkspace || captureError))) return
        setError('')
        try {
          const outcome = await discussion.start(pending ? { retry: true } : { workspaceId, snapshot: Object.freeze({ ...captured, scope: Object.freeze(scope) }) })
          if (!mountedRef.current) return
          if (outcome.opened) onClose()
          else setCompleted(true)
        } catch (failure) {
          if (mountedRef.current) setError(failure instanceof Error ? failure.message : String(failure))
        }
      }
      const onKeyDown = event => {
        event.stopPropagation()
        if (event.isComposing) return
        if (event.key === 'Escape') { event.preventDefault(); onClose(); return }
        if (event.key !== 'Tab') return
        const nodes = [...dialogRef.current.querySelectorAll('button:not(:disabled),select:not(:disabled),input:not(:disabled),[tabindex="0"]')]
        if (!nodes.length) { event.preventDefault(); dialogRef.current.focus(); return }
        const first = nodes[0], last = nodes[nodes.length - 1]
        if (event.shiftKey && (document.activeElement === first || document.activeElement === dialogRef.current)) { event.preventDefault(); last.focus() }
        else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialogRef.current)) { event.preventDefault(); first.focus() }
      }
      return h(DiscussionBackdrop, { onClose },
        h('section', { ref: dialogRef, className: 'bs-discussion-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bs-discussion-title', 'aria-describedby': 'bs-discussion-hint', tabIndex: -1, onKeyDown },
          h('h2', { id: 'bs-discussion-title' }, t(pending ? 'discussionResume' : 'discussPage')),
          hasText ? h('div', { className: 'bs-discussion-summary' },
            h(DiscussionHeading, { snapshot: captured }),
            h(DiscussionText, { t, snapshot: captured, preview: true, typography: { ...captured.typography, fontSize: 16, lineHeight: 1.65 } }))
            : !visibleError && h('p', { className: 'bs-discussion-error' }, t('discussionNoText')),
          hasText && (captured.truncated || captured.coverage?.status === 'partial') && h('p', null, t(captured.truncated ? 'sidebarTruncated' : 'discussionPartial')),
          pending ? h('p', { title: selectedWorkspace?.path }, t('discussionPending'), ' ', selectedWorkspace ? workspaceName(selectedWorkspace, choices) : pending.workspaceId) : null,
          pending && captured?.scope && h('p', null, t('discussionScope'), ' · ', scopeLabel(t, captured.scope)),
          !pending && !completed && hasText ? h(React.Fragment, null,
            h('label', { className: 'bs-discussion-workspace' }, t('discussionWorkspace'),
              h('select', { value: workspaceId, title: selectedWorkspace?.path, onChange: event => setWorkspaceId(event.target.value), disabled: busy, 'aria-label': t('discussionWorkspace') },
                h('option', { value: '' }, t('discussionChooseWorkspace')),
                choices.map(item => h('option', { key: item.workspaceId, value: item.workspaceId, title: item.path }, workspaceName(item, choices))))),
            choices.length ? h(DiscussionScope, { t, value: scope, onChange: setScope, disabled: busy }) : h('p', null, t('discussionNoWorkspaces'))) : null,
          h('p', { id: 'bs-discussion-hint' }, hasText && !completed ? t('discussionHint') : ''),
          visibleError ? h('p', { className: 'bs-discussion-error', role: 'alert' }, visibleError) : null,
          completed ? h('p', { role: 'status' }, t('discussionSaved')) : null,
          h('div', { className: 'bs-discussion-actions' },
            pending && !busy ? h('button', { type: 'button', className: 'bs-button', onClick: () => { discussion.discard(); onClose() } }, t('discussionDiscard')) : null,
            h('button', { type: 'button', className: 'bs-button', onClick: onClose }, t('dismiss')),
            completed ? null : h('button', { type: 'button', className: 'bs-button bs-button-primary', onClick: start, disabled: !ready || busy || !hasText || (!pending && (!selectedWorkspace || Boolean(captureError))) }, busy ? t('discussionCreating') : t(pending ? 'discussionRetry' : 'discussionCreate')),
          ),
        ),
      )
    }

    // ----- [reader:epub] -----
    // EPUB reader: chapter frame, paged layout, TOC/bookmarks aside and
    // read-aloud sentence mapping.

    // Selection → annotation anchor mapping. Both helpers work in the
    // whitespace-normalised chapter text produced by
    // assets/lib/text-index.mjs buildSpeechIndex: that is the space the
    // annotation model stores (chapterIndex + start/end) and the renderer uses
    // to rebuild Ranges. Element boundary points are resolved to the nearest
    // text node so a selection that starts or ends on a paragraph still anchors.
    function resolveTextBoundary(node, offset, edge) {
      if (node === null || node === undefined) return null
      if (node.nodeType === 3) return { node, offset: Math.max(0, Math.min(node.nodeValue.length, offset)) }
      if (node.nodeType !== 1 && node.nodeType !== 11) return null
      const children = node.childNodes
      if (!children || children.length === 0) return null
      const descend = (child, first) => {
        if (child === null || child === undefined) return null
        if (child.nodeType === 3) return { node: child, offset: first ? 0 : child.nodeValue.length }
        if (child.nodeType !== 1) return null
        const nested = child.childNodes
        if (!nested || nested.length === 0) return null
        if (first) {
          for (let index = 0; index < nested.length; index += 1) {
            const found = descend(nested[index], true)
            if (found !== null) return found
          }
          return null
        }
        for (let index = nested.length - 1; index >= 0; index -= 1) {
          const found = descend(nested[index], false)
          if (found !== null) return found
        }
        return null
      }
      const boundary = Math.max(0, Math.min(children.length, offset))
      if (edge === 'start') {
        for (let cursor = boundary; cursor < children.length; cursor += 1) {
          const found = descend(children[cursor], true)
          if (found !== null) return found
        }
        for (let cursor = boundary - 1; cursor >= 0; cursor -= 1) {
          const found = descend(children[cursor], false)
          if (found !== null) return found
        }
        return null
      }
      for (let cursor = boundary - 1; cursor >= 0; cursor -= 1) {
        const found = descend(children[cursor], false)
        if (found !== null) return found
      }
      for (let cursor = boundary; cursor < children.length; cursor += 1) {
        const found = descend(children[cursor], true)
        if (found !== null) return found
      }
      return null
    }

    function flatOffsetForBoundary(index, boundary) {
      if (boundary === null) return null
      // Entries are monotonic inside one text node, so binary search the first
      // character at or after the DOM point. The per-node map is cached on the
      // freshly built index, so a right click builds it once.
      let points = index.annotationPoints
      if (!(points instanceof Map)) {
        points = new Map()
        for (let flat = 0; flat < index.entries.length; flat += 1) {
          const entry = index.entries[flat]
          let record = points.get(entry.node)
          if (record === undefined) {
            record = { first: flat, offsets: [] }
            points.set(entry.node, record)
          }
          record.offsets.push(entry.offset)
        }
        index.annotationPoints = points
      }
      const record = points.get(boundary.node)
      if (record === undefined) return null
      let low = 0
      let high = record.offsets.length
      while (low < high) {
        const middle = (low + high) >> 1
        if (record.offsets[middle] < boundary.offset) low = middle + 1
        else high = middle
      }
      return record.first + low
    }

    // Returns the fromSelection() payload for a live DOM selection, or null when
    // the selection has no anchorable text (empty, outside the chapter body, or
    // the text-index module is unavailable). Callers disable the annotation
    // actions instead of letting a null cross the event handler.
    function annotationAnchorForSelection(documentNode, selection, chapterIndex) {
      const textIndex = clientLib('text-index')
      if (textIndex === null || selection === null || typeof selection.getRangeAt !== 'function') return null
      if (!(selection.rangeCount > 0)) return null
      let index
      try {
        index = textIndex.buildSpeechIndex(documentNode)
      } catch {
        return null
      }
      if (index.flat === '' || index.entries.length === 0) return null
      const range = selection.getRangeAt(0)
      const startBoundary = resolveTextBoundary(range.startContainer, range.startOffset, 'start')
      const endBoundary = resolveTextBoundary(range.endContainer, range.endOffset, 'end')
      let start = flatOffsetForBoundary(index, startBoundary)
      let end = flatOffsetForBoundary(index, endBoundary)
      if (start === null || end === null) return null
      if (start > end) {
        const swap = start
        start = end
        end = swap
      }
      while (start < end && /\s/u.test(index.flat[start])) start += 1
      while (end > start && /\s/u.test(index.flat[end - 1])) end -= 1
      if (end <= start) return null
      const quote = index.flat.slice(start, end)
      if (quote === '') return null
      return {
        chapterIndex,
        start,
        end,
        quote,
        prefix: index.flat.slice(Math.max(0, start - 40), start),
        suffix: index.flat.slice(end, Math.min(index.flat.length, end + 40)),
      }
    }

    function EpubReader({ t, book, readerTheme, setReaderTheme, onBack, defaultSettings, discussion, workspaces, discussionWorkspace }) {
      const base = useMemo(() => transportBase(), [])
      const readerState = useReaderState(base, book)
      const [status, setStatus] = useState('loading')
      const [error, setError] = useState('')
      const [data, setData] = useState(null)
      const [epubModule, setEpubModule] = useState(null)
      const [snapshotModule, setSnapshotModule] = useState(null)
      const [snapshotLoadError, setSnapshotLoadError] = useState('')
      const [discussionState, setDiscussionState] = useState(null)
      const [directBusy, setDirectBusy] = useState(false)
      const discussionClickRef = useRef(false)
      const [chapter, setChapter] = useState(0)
      const [scrollRatio, setScrollRatio] = useState(0)
      const [settings, setSettings] = useState(() => ({ ...DEFAULT_READING_SETTINGS, ...(defaultSettings || {}) }))
      const [settingsOpen, setSettingsOpen] = useState(false)
      const [tocOpen, setTocOpen] = useState(() => {
        try { return localStorage.getItem(TOC_STORAGE_KEY) !== 'closed' } catch { return true }
      })
      const [tocQuery, setTocQuery] = useState('')
      const dismissCompactToc = () => {
        if (menuHostRef.current?.clientWidth <= 720) setTocOpen(false)
      }
      const [asideTab, setAsideTab] = useState('toc')
      const [attempt, setAttempt] = useState(0)
      const [pageIndex, setPageIndex] = useState(0)
      const [activeSection, setActiveSection] = useState(null)
      const [currentBookmarkId, setCurrentBookmarkId] = useState(null)
      const [pageCount, setPageCount] = useState(1)
      const [pageColumns, setPageColumns] = useState(1)
      const [bookPageCounts, setBookPageCounts] = useState(null)
      const [frameSize, setFrameSize] = useState({ width: 0, height: 0 })
      const [selectionMenu, setSelectionMenu] = useState(null)
      const [annotationOpen, setAnnotationOpen] = useState(false)
      const [annotationStyle, setAnnotationStyle] = useState(() => normalizeAnnotationStyleValue(undefined))
      const [readingSort, setReadingSort] = useState('position')
      const [readingQuery, setReadingQuery] = useState('')
      const frameRef = useRef(null)
      const menuHostRef = useRef(null)
      const displayedChapterRef = useRef(null)
      const frameWrapRef = useRef(null)
      const probeFrameRef = useRef(null)
      const probeTokenRef = useRef(0)
      const imageCacheRef = useRef(new Map())
      const scrollRatioRef = useRef(0)
      const positionRatioRef = useRef(0)
      const pendingRatioRef = useRef(0)
      const pendingLocatorRef = useRef('')
      const anchorRef = useRef('')
      const targetAnnotationRef = useRef(null)
      const chapterRef = useRef(0)
      const restoringRef = useRef(false)
      const frameCleanupRef = useRef(null)
      const layoutGenerationRef = useRef(0)
      const speechRangeRef = useRef(null)
      // Annotation ranges are cached per chapter document: the stored anchors
      // are chapter-local text offsets, so they must be mapped onto the live
      // DOM again after every chapter change.
      const annotationRangesRef = useRef({ document: null, source: null, ranges: [] })
      const highlightFallbackRef = useRef(false)
      const lastSavedProgressRef = useRef('')
      const pageIndexRef = useRef(0)
      const pageCountRef = useRef(1)
      const pageColumnsRef = useRef(1)
      const pageAnchorRef = useRef(null)
      const turnPageRef = useRef(() => {})
      const themeTick = useThemeTick()
      const settingsRef = useRef(settings)
      // The annotation style is a separate slice of state: dragging its sliders
      // must not replace the reader settings object identity, or the paged
      // layout effect would reflow the chapter on every input event.
      const annotationStyleRef = useRef(annotationStyle)
      const palette = useMemo(() => readingPalette(readerTheme), [readerTheme, themeTick])
      const paletteRef = useRef(palette)

      // ----- [frame:highlights] -----
      // Read-aloud paints the spoken sentence as a true colour inversion and
      // every annotation of the current chapter above it. Both layers are
      // rebuilt from the live chapter DOM whenever the sentence, the page, the
      // font or the annotation list changes; a browser without the CSS Custom
      // Highlight API keeps the legacy marker band (`plan.fallback === 'overlay'`).
      const resolveAnnotationRanges = useCallback((documentNode, annotations, chapter) => {
        const textIndex = clientLib('text-index')
        if (textIndex === null || annotations.length === 0) return []
        const cache = annotationRangesRef.current
        if (cache.document === documentNode && cache.source === annotations && cache.chapter === chapter) return cache.ranges
        // One index per chapter document; only then are the stored text offsets
        // mapped onto live text nodes.
        const index = textIndex.buildSpeechIndex(documentNode)
        const ranges = []
        for (const annotation of annotations) {
          if (annotation === null || typeof annotation !== 'object') continue
          if (annotation.chapterIndex !== chapter) continue
          if (!Number.isInteger(annotation.start) || !Number.isInteger(annotation.end) || annotation.end <= annotation.start) continue
          const start = index.entries[annotation.start]
          const end = index.entries[annotation.end - 1]
          if (!start || !end) continue
          try {
            const range = documentNode.createRange()
            range.setStart(start.node, Math.min(start.offset, (start.node.nodeValue || '').length))
            range.setEnd(end.node, Math.min(end.offset + 1, (end.node.nodeValue || '').length))
            ranges.push({ ...annotation, range })
          } catch {
            // A stale anchor must not break the repaint of the other entries.
          }
        }
        annotationRangesRef.current = { document: documentNode, source: annotations, chapter, ranges }
        return ranges
      }, [])

      const repaintHighlights = useCallback((documentNode) => {
        const highlights = clientLib('highlights')
        const liveFrame = frameRef.current
        if (!documentNode || (liveFrame !== null && liveFrame.contentDocument !== documentNode)) return null
        const speechRange = speechRangeRef.current
        const spoken = speechRange !== null && typeof documentNode.contains === 'function' && documentNode.contains(speechRange.startContainer)
          ? { range: speechRange }
          : null
        // A range from a replaced chapter is meaningless here; dropping it also
        // lets the next sentence start from a clean slate.
        if (spoken === null) speechRangeRef.current = null
        const stored = readerState.stateRef.current
        const storedAnnotations = stored !== null && stored !== undefined && Array.isArray(stored.annotations) ? stored.annotations : []
        const chapter = chapterRef.current
        const resolved = resolveAnnotationRanges(documentNode, storedAnnotations, chapter)
        if (highlights === null) {
          // The module itself failed to load: losing the band would lose the
          // only position cue read-aloud has, so keep the legacy marker.
          highlightFallbackRef.current = true
          if (spoken !== null) paintSpeechGlass(documentNode, spoken.range)
          else clearSpeechGlass(documentNode)
          return null
        }
        const plan = highlights.buildHighlightPlan({
          palette: paletteRef.current,
          readAloud: spoken,
          annotations: resolved,
          chapterIndex: chapter,
          // CSS.highlights lives on the chapter window, not on the parent
          // window that runs this glue: the probe must look at the former.
          win: documentNode.defaultView || null,
        })
        highlights.applyHighlightPlan(documentNode, plan)
        highlightFallbackRef.current = plan.fallback === 'overlay'
        if (plan.fallback === 'overlay') {
          // Without the CSS Custom Highlight API the sentence falls back to the
          // marker band; annotation data is untouched and simply not painted.
          if (spoken !== null) paintSpeechGlass(documentNode, spoken.range)
          else clearSpeechGlass(documentNode)
        } else {
          clearSpeechGlass(documentNode)
        }
        return plan
      }, [resolveAnnotationRanges])

      // Closing the read-aloud window resets the sentence selection: the
      // highlight must disappear with the dock instead of outliving it.
      const clearSpeechHighlight = useCallback(() => {
        speechRangeRef.current = null
        const frame = frameRef.current
        const documentNode = frame && frame.contentDocument
        if (documentNode) repaintHighlights(documentNode)
      }, [repaintHighlights])

      // A replaced chapter document must not keep its registry entries or its
      // ::highlight() style element alive.
      const clearDisplayedHighlights = useCallback(() => {
        const previous = displayedChapterRef.current
        if (previous === null || previous === undefined || !previous.document) return
        const liveFrame = frameRef.current
        const liveDocument = liveFrame === null ? null : liveFrame.contentDocument
        if (liveDocument === previous.document) return
        const highlights = clientLib('highlights')
        if (highlights === null) return
        try {
          highlights.clearHighlights(previous.document)
        } catch {
          // A detached document cannot be cleaned; nothing is left to clean.
        }
      }, [])

      // The reader preloads the clipboard helper, so copying stays synchronous
      // on the gesture; the promise fallback keeps a lost preload recoverable.
      const copyText = useCallback((text) => {
        const module = clientLib('clipboard')
        if (module !== null) return module.writeClipboard(text)
        return loadClientLib(base, 'clipboard').then((loaded) => loaded.writeClipboard(text)).catch(() => false)
      }, [base])

      const metrics = useMemo(() => buildChapterMetrics(data ? data.chapters : []), [data])
      const toc = useMemo(() => {
        if (data === null) return []
        if (data.toc.length > 0) return data.toc
        return data.chapters.map((entry, index) => ({
          label: entry.label || chapterLabel(t, index),
          chapterIndex: index,
          anchor: '',
          depth: 0,
        }))
      }, [data, t])

      const sectionsByChapter = useMemo(() => {
        const grouped = new Map()
        for (const entry of toc) {
          if (!grouped.has(entry.chapterIndex)) grouped.set(entry.chapterIndex, [])
          grouped.get(entry.chapterIndex).push(entry)
        }
        return grouped
      }, [toc])

      const saveEpubProgress = useCallback(
        (index, ratio, immediate = false, position = ratio) => {
          if (data === null || !readerState.loaded) return
          const safeRatio = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0))
          const locator = clientLib('epub-location').encodePageLocator(pageAnchorRef.current, frameRef.current?.contentDocument?.body)
          const progressKey = `${locator}:${index}:${safeRatio.toFixed(5)}:${position.toFixed(5)}:${anchorRef.current || ''}`
          if (!immediate && lastSavedProgressRef.current === progressKey) return
          lastSavedProgressRef.current = progressKey
          const percent = metrics.percentFor(index, safeRatio)
          readerState.save(
            {
              progress: {
                format: 'epub',
                chapterIndex: index,
                chapterPath: data.chapters[index] ? data.chapters[index].path : '',
                scrollRatio: position,
                ...(locator ? { pageLocator: locator, locatorRevision: data.sourceRevision } : {}),
                percent,
                anchor: anchorRef.current || '',
                updatedAt: Date.now(),
              },
            },
            immediate,
          )
        },
        [data, metrics, readerState.loaded, readerState.save],
      )

      const exitReader = useCallback(
        (percent) => onBack(typeof percent === 'number' ? percent : null, readerState.flush),
        [onBack, readerState.flush],
      )

      const updateSettings = useCallback(
        (patch) => {
          const next = { ...settingsRef.current, ...patch }
          settingsRef.current = next
          setSettings(next)
          readerState.save({ settings: next })
        },
        [readerState.save],
      )

      const capturePagedAnchor = useCallback(() => {
        const frame = frameRef.current
        const documentNode = frame && frame.contentDocument
        const windowNode = frame && frame.contentWindow
        if (!documentNode || !documentNode.body || !windowNode) return
        const info = clientLib('epub-pagination').pagedMetrics(documentNode, windowNode)
        if (info === null) return
        const { pageAnchorRect } = clientLib('epub-location')
        function visibleTextAt(x, y) {
          let node, offset
          if (documentNode.caretRangeFromPoint) {
            const caret = documentNode.caretRangeFromPoint(x, y)
            node = caret?.startContainer
            offset = caret?.startOffset
          } else {
            const caret = documentNode.caretPositionFromPoint?.(x, y)
            node = caret?.offsetNode
            offset = caret?.offset
          }
          if (node?.nodeType !== 3 || !node.length) return null
          const anchor = { node, offset: Math.min(offset, node.length - 1) }
          const rect = pageAnchorRect(documentNode, anchor)
          return rect && rect.width > 0 && rect.height > 0 &&
            rect.left >= -1 && rect.right <= windowNode.innerWidth + 1 &&
            rect.top >= -1 && rect.bottom <= windowNode.innerHeight + 1 ? anchor : null
        }
        let anchor = visibleTextAt(info.padLeft + 3, info.padTop + 3)
        // At a column break, hit-testing the margin can return a caret on the
        // preceding page. Use the first visible line of the current fragment.
        if (!anchor) {
          const walker = documentNode.createTreeWalker(documentNode.body, NodeFilter.SHOW_TEXT)
          const range = documentNode.createRange()
          while (!anchor && walker.nextNode()) {
            range.selectNodeContents(walker.currentNode)
            for (const line of range.getClientRects()) {
              if (line.width < 1 || line.left < 0 || line.left >= windowNode.innerWidth ||
                  line.top < 0 || line.bottom > windowNode.innerHeight + 1) continue
              anchor = visibleTextAt(line.left + Math.min(1, line.width / 2), line.top + line.height / 2)
              if (anchor) break
            }
          }
        }
        if (anchor) {
          pageAnchorRef.current = anchor
          return
        }
        const nodes = documentNode.body.querySelectorAll('p,h1,h2,h3,h4,h5,h6,li,blockquote,pre,figure,img,table')
        for (const node of nodes) {
          const rect = node.getBoundingClientRect()
          if (rect.width === 0 && rect.height === 0) continue
          if (rect.right <= 0 || rect.left >= windowNode.innerWidth || rect.bottom <= 0 || rect.top >= windowNode.innerHeight) continue
          pageAnchorRef.current = { element: node }
          return
        }
      }, [])

      const pageForAnchor = useCallback((documentNode, info, anchorValue) => {
        if (anchorValue === null) return null
        const body = documentNode.body
        const previous = body.scrollLeft
        body.scrollLeft = 0
        const rect = clientLib('epub-location').pageAnchorRect(documentNode, anchorValue)
        if (!rect || (rect.width === 0 && rect.height === 0)) {
          body.scrollLeft = previous
          return null
        }
        const page = Math.max(0, Math.min(info.pages - 1, clientLib('epub-pagination').pageAtX(rect.left, info)))
        body.scrollLeft = previous
        return page
      }, [])

      const updateCurrentBookmark = useCallback((documentNode) => {
        const chapterIndex = chapterRef.current
        const visibleChapter = displayedChapterRef.current
        if (!documentNode || visibleChapter?.document !== documentNode || visibleChapter.chapter !== chapterIndex) return
        const location = clientLib('epub-location')
        const stored = readerState.stateRef.current?.bookmarks
        const marks = Array.isArray(stored) ? stored : []
        const columns = pageColumnsRef.current
        const bookmark = marks.find((mark) => {
          if (mark?.format !== 'epub' || mark.chapterIndex !== chapterIndex) return false
          const locator = location.matchingPageLocator(mark, data?.chapters[chapterIndex], data?.sourceRevision)
          const anchor = location.decodePageLocator(locator, documentNode.body)
          const rect = anchor && location.pageAnchorRect(documentNode, anchor)
          if (rect && rect.width > 0 && rect.height > 0) {
            const view = documentNode.defaultView
            return rect.right > 0 && rect.left < view.innerWidth && rect.bottom > 0 && rect.top < view.innerHeight
          }
          if (mark.anchor && mark.anchor === anchorRef.current) return true
          const ratio = Math.min(1, Math.max(0, Number(mark.scrollRatio) || 0))
          const page = Math.round(ratio * (pageCountRef.current - 1))
          return Math.floor(page / columns) * columns === pageIndexRef.current
        })
        setCurrentBookmarkId(bookmark?.id ?? null)
      }, [data, readerState.stateRef])

      const layoutPagedFrame = useCallback(
        (frame, options = {}) => {
          const documentNode = frame && frame.contentDocument
          const windowNode = frame && frame.contentWindow
          if (!documentNode || !documentNode.body || !windowNode || documentNode.URL === 'about:blank') return
          const generation = ++layoutGenerationRef.current
          // The speech band is viewport-fixed; a re-layout (page turn, resize,
          // mode switch) would leave it over different text, so drop it first.
          clearSpeechGlass(documentNode)
          const pagination = clientLib('epub-pagination')
          pagination.configurePagedColumns(documentNode, settingsRef.current.pageSpread)
          const body = documentNode.body
          body.scrollLeft = 0
          const info = pagination.pagedMetrics(documentNode, windowNode)
          if (info === null) return
          let page = pageIndexRef.current
          let resolvedAnchor = null
          const targetAnchor = typeof options.targetAnchor === 'string' ? options.targetAnchor : ''
          const annotation = options.annotation
          const match = annotation && resolveAnnotationRanges(documentNode, [annotation], chapterRef.current)[0]
          const savedAnchor = clientLib('epub-location').decodePageLocator(options.locator, body)
          const savedPage = pageForAnchor(documentNode, info, savedAnchor)
          if (savedPage !== null) {
            resolvedAnchor = savedAnchor
            page = savedPage
          } else if (match) {
            page = pagination.rangePage(documentNode, windowNode, match.range) ?? 0
            resolvedAnchor = { node: match.range.startContainer, offset: match.range.startOffset }
          } else if (targetAnchor !== '') {
            const target = documentNode.getElementById(decodeAnchor(targetAnchor))
            if (target !== null) {
              body.scrollLeft = 0
              const rect = target.getBoundingClientRect()
              resolvedAnchor = { element: target }
              page = pagination.pageAtX(rect.left, info)
            } else if (Number.isFinite(options.targetRatio)) {
              page = Math.round(options.targetRatio * (info.pages - 1))
            }
          } else if (options.restoreAnchor) {
            // The text can cross a page boundary even when the page count stays the same.
            const anchored = pageForAnchor(documentNode, info, pageAnchorRef.current)
            if (anchored !== null) page = anchored
            else {
              pageAnchorRef.current = null
              if (Number.isFinite(options.targetRatio)) page = Math.round(options.targetRatio * (info.pages - 1))
            }
          } else if (Number.isFinite(options.targetRatio)) {
            page = Math.round(options.targetRatio * (info.pages - 1))
          } else if (Number.isFinite(options.targetPage)) {
            page = options.targetPage
          }
          page = pagination.showPagedSpread(body, info, page)
          let currentSection = null
          for (const entry of sectionsByChapter.get(chapterRef.current) || []) {
            if (!entry.anchor) {
              currentSection ??= entry
              continue
            }
            const target = documentNode.getElementById(decodeAnchor(entry.anchor))
            const rect = target?.getClientRects()[0]
            if (!rect || rect.left >= body.clientWidth) continue
            currentSection = entry
            if (entry.anchor === targetAnchor && rect.right >= 0) break
          }
          setActiveSection(currentSection)
          setPageIndex(page)
          pageIndexRef.current = page
          setPageCount(info.pages)
          pageCountRef.current = info.pages
          setPageColumns(info.columns)
          pageColumnsRef.current = info.columns
          updateCurrentBookmark(documentNode)
          const ratio = info.pages <= 1 ? (chapterRef.current === data?.chapters.length - 1 ? 1 : 0) : (Math.min(page + info.columns, info.pages) - 1) / (info.pages - 1)
          // A one-page chapter starts at zero even when its last page counts as read.
          positionRatioRef.current = info.pages > 1 ? ratio : 0
          scrollRatioRef.current = ratio
          setScrollRatio(ratio)
          // Keep the same reading anchor throughout successive reflows. Taking
          // the new page's first word after every resize drifts backwards as
          // line breaks change, even though each individual restore looks valid.
          if (resolvedAnchor) {
            pageAnchorRef.current = resolvedAnchor
          } else if (!options.restoreAnchor || pageAnchorRef.current === null) {
            pageAnchorRef.current = null
            // Capture right away: a scheduled capture loses to the next layout
            // call and leaves a stale anchor from the previous spread.
            if (generation === layoutGenerationRef.current) capturePagedAnchor()
          }
          if (options.save && generation === layoutGenerationRef.current) {
            saveEpubProgress(chapterRef.current, ratio, false, positionRatioRef.current)
          }
          // A reflow keeps the Range objects valid, but the overlay fallback
          // band is viewport-fixed and a repaint keeps both layers in step with
          // the new column geometry.
          if (generation === layoutGenerationRef.current) repaintHighlights(documentNode)
        },
        [capturePagedAnchor, data, pageForAnchor, repaintHighlights, resolveAnnotationRanges, saveEpubProgress, sectionsByChapter, updateCurrentBookmark],
      )

      useEffect(() => {
        chapterRef.current = chapter
      }, [chapter])

      useEffect(() => {
        if (!readerState.loaded) return undefined
        let cancelled = false
        setStatus('loading')
        setError('')
        let releaseFonts
        pendingLocatorRef.current = ''
        setData(null)
        setEpubModule(null)
        setSnapshotModule(null)
        setSnapshotLoadError('')
        setChapter(0)
        setScrollRatio(0)
        setAsideTab('toc')
        setPageIndex(0)
        setPageCount(1)
        pageIndexRef.current = 0
        pageCountRef.current = 1
        pageAnchorRef.current = null
        scrollRatioRef.current = 0
        pendingRatioRef.current = 0
        anchorRef.current = ''
        targetAnnotationRef.current = null
        chapterRef.current = 0
        restoringRef.current = false
        imageCacheRef.current.clear()
        ;(async () => {
          try {
            const [module, snapshotSupport] = await Promise.all([
              loadEpubModule(base),
              loadReadingSnapshot(base).catch(failure => {
                if (!cancelled) setSnapshotLoadError(failure instanceof Error ? failure.message : String(failure))
                return null
              }),
              loadReadingFonts(base),
              loadClientLib(base, 'epub-location'),
              loadClientLib(base, 'epub-pagination'),
              // Warm the shared browser modules before the reader renders.
              preloadClientLibs(base),
            ])
            const response = await fetch(resourceUrl(base, `${API_ROOT}/books/${book.id}/file`))
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            const bytes = new Uint8Array(await response.arrayBuffer())
            if (cancelled) return
            const parsed = module.parseEpub(bytes)
            releaseFonts = () => module.releasePublicationFonts(parsed)
            parsed.sourceRevision = response.headers.get('X-Bookshelf-Source-Revision') || ''
            if (cancelled) return
            setSnapshotModule(snapshotSupport)
            const storedSettings = readerState.stateRef.current && readerState.stateRef.current.settings
            const stored = storedSettings && typeof storedSettings === 'object' && !Array.isArray(storedSettings) ? storedSettings : {}
            const nextSettings = {
              ...DEFAULT_READING_SETTINGS,
              ...(defaultSettings || {}),
              ...stored,
            }
            // An old per-book preset is an explicit override, including when
            // a newer global default now selects a named font or font style.
            if (typeof stored.fontFamily === 'string' && typeof stored.fontName !== 'string') {
              nextSettings.fontName = ''
              nextSettings.fontWeight = 0
              nextSettings.fontStyle = 'normal'
            }
            if (stored.pageMargin === undefined && typeof stored.readingWidth === 'string') {
              nextSettings.pageMargin = stored.readingWidth === 'wide' ? 'compact' : 'standard'
            }
            // The annotations module is preloaded by now, so the stored style is
            // normalised against DEFAULT_ANNOTATION_STYLE instead of trusting a
            // hand-edited state.json.
            const loadedAnnotationStyle = normalizeAnnotationStyleValue(nextSettings.annotationStyle)
            nextSettings.annotationStyle = loadedAnnotationStyle
            annotationStyleRef.current = loadedAnnotationStyle
            setAnnotationStyle(loadedAnnotationStyle)
            settingsRef.current = nextSettings
            setSettings(nextSettings)
            const saved = readerState.stateRef.current && readerState.stateRef.current.progress
            const savedValid =
              saved &&
              saved.format === 'epub' &&
              Number.isInteger(saved.chapterIndex) &&
              saved.chapterIndex >= 0 &&
              saved.chapterIndex < parsed.chapters.length
            let startChapter = 0
            let startAnchor = ''
            let startScroll = 0
            if (savedValid) {
              startChapter = saved.chapterIndex
              pendingLocatorRef.current = clientLib('epub-location').matchingPageLocator(saved, parsed.chapters[startChapter], parsed.sourceRevision)
              startAnchor = typeof saved.anchor === 'string' ? saved.anchor : ''
              startScroll = Math.min(1, Math.max(0, Number(saved.scrollRatio) || 0))
            } else if (!chapterHasVisibleContent(parsed.chapters[0] && parsed.chapters[0].html)) {
              const candidate = parsed.toc.find((entry) => entry.chapterIndex > 0 && chapterHasVisibleContent(parsed.chapters[entry.chapterIndex] && parsed.chapters[entry.chapterIndex].html))
              if (candidate !== undefined) {
                startChapter = candidate.chapterIndex
                startAnchor = candidate.anchor || ''
              } else {
                const firstContent = parsed.chapters.findIndex((entry) => chapterHasVisibleContent(entry.html))
                if (firstContent > 0) startChapter = firstContent
              }
            }
            chapterRef.current = startChapter
            anchorRef.current = startAnchor
            pendingRatioRef.current = startScroll
            scrollRatioRef.current = startScroll
            restoringRef.current = Boolean(savedValid) || startAnchor !== '' || startScroll > 0
            setChapter(startChapter)
            setScrollRatio(startScroll)
            setEpubModule(module)
            setData(parsed)
            setStatus('ready')
          } catch (failure) {
            if (!cancelled) {
              setError(failure instanceof Error ? failure.message : String(failure))
              setStatus('error')
            }
          }
        })()
        return () => {
          cancelled = true
          releaseFonts?.()
        }
      }, [readerState.loaded, base, book.id, attempt, t])

      useLayoutEffect(
        () => () => {
          if (frameCleanupRef.current) {
            frameCleanupRef.current()
            frameCleanupRef.current = null
          }
          // Leaving the chapter (or the reader) must not leave the previous
          // document's highlight layers registered on its window.
          clearDisplayedHighlights()
        },
        [chapter, clearDisplayedHighlights],
      )

      const resourceIndex = useMemo(() => {
        const index = new Map()
        if (data === null) return index
        for (const path of Object.keys(data.resources)) index.set(path.toLowerCase(), path)
        data.chapters.forEach((entry, position) => index.set(`chapter:${entry.path.toLowerCase()}`, position))
        return index
      }, [data])

      const chapterHtml = useMemo(() => {
        if (data === null || epubModule === null) return ''
        try {
          return epubModule.renderChapterHtml({
            data,
            chapterIndex: chapter,
            resourceIndex,
            imageCache: imageCacheRef.current,
            readingCss: READING_CSS,
            tooLargeText: t('chapterTooLarge'),
          })
        } catch (failure) {
          return `<!doctype html><html><head><meta charset="utf-8"><style>${READING_CSS}</style></head><body><p>${escapeHtml(failure instanceof Error ? failure.message : String(failure))}</p></body></html>`
        }
      }, [data, epubModule, chapter, resourceIndex, t])

      const goTo = useCallback(
        (index, targetAnchor, targetRatio, annotation = null, locator = '') => {
          if (data === null) return
          const safeIndex = Math.min(data.chapters.length - 1, Math.max(0, Number(index) || 0))
          const nextAnchor = typeof targetAnchor === 'string' ? targetAnchor : ''
          const nextRatio = Math.min(1, Math.max(0, Number.isFinite(targetRatio) ? targetRatio : 0))
          anchorRef.current = nextAnchor
          const frame = frameRef.current
          const visibleChapter = displayedChapterRef.current
          if (safeIndex === chapterRef.current && visibleChapter?.chapter === safeIndex && visibleChapter.document === frame?.contentDocument) {
            layoutPagedFrame(frame, { targetAnchor: nextAnchor, targetRatio: nextRatio, annotation, locator, save: true })
            return
          }
          targetAnnotationRef.current = annotation
          chapterRef.current = safeIndex
          pendingRatioRef.current = nextRatio
          pendingLocatorRef.current = locator
          restoringRef.current = false
          pageAnchorRef.current = null
          setCurrentBookmarkId(null)
          setPageIndex(0)
          pageIndexRef.current = 0
          setPageCount(1)
          pageCountRef.current = 1
          setChapter(safeIndex)
          setScrollRatio(nextRatio)
          scrollRatioRef.current = nextRatio
          saveEpubProgress(safeIndex, nextRatio)
        },
        [data, layoutPagedFrame, saveEpubProgress],
      )

      const turnPage = useCallback(
        (direction) => {
          if (data === null) return
          const frame = frameRef.current
          if (frame === null) return
          const page = pageIndexRef.current
          const pages = pageCountRef.current
          const columns = pageColumnsRef.current
          if (direction < 0) {
            if (page > 0) {
              anchorRef.current = ''
              layoutPagedFrame(frame, { targetPage: page - columns, save: true })
              return
            }
            if (chapterRef.current > 0) {
              anchorRef.current = ''
              goTo(chapterRef.current - 1, '', 1)
            }
            return
          }
          if (page + columns < pages) {
            anchorRef.current = ''
            layoutPagedFrame(frame, { targetPage: page + columns, save: true })
            return
          }
          if (chapterRef.current < data.chapters.length - 1) {
            anchorRef.current = ''
            goTo(chapterRef.current + 1, '', 0)
          }
        },
        [data, goTo, layoutPagedFrame],
      )

      useEffect(() => {
        turnPageRef.current = turnPage
      }, [turnPage])

      // The selection menu belongs to one place in one chapter; moving away or
      // clicking elsewhere retires it.
      useEffect(() => {
        setSelectionMenu(null)
      }, [chapter, pageIndex])

      useEffect(() => {
        if (selectionMenu === null) return undefined
        const close = (event) => {
          if (event && event.target && typeof event.target.closest === 'function' && event.target.closest('.bs-selection-menu') !== null) return
          setSelectionMenu(null)
        }
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          // Dismissing this menu must not also trigger the shell-level Escape
          // action (leaving the book), so the event stops here.
          event.preventDefault()
          event.stopPropagation()
          setSelectionMenu(null)
        }
        document.addEventListener('mousedown', close, true)
        document.addEventListener('keydown', onKey)
        window.addEventListener('resize', close)
        return () => {
          document.removeEventListener('mousedown', close, true)
          document.removeEventListener('keydown', onKey)
          window.removeEventListener('resize', close)
        }
      }, [selectionMenu])

      // The annotation style popover is transient too: Escape closes it without
      // leaving the book.
      useEffect(() => {
        if (!annotationOpen) return undefined
        const onKey = (event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          setAnnotationOpen(false)
        }
        document.addEventListener('keydown', onKey)
        return () => document.removeEventListener('keydown', onKey)
      }, [annotationOpen])

      const wheelBurst = useRef(null)
      const onFrameLoad = useCallback(() => {
        const frame = frameRef.current
        const documentNode = frame && frame.contentDocument
        const windowNode = frame && frame.contentWindow
        if (!documentNode || !windowNode) return
        // A chapter swap replaces the frame document: the previous document's
        // ::highlight() rules and registry entries would otherwise leak.
        clearDisplayedHighlights()
        paintFrame(documentNode, settingsRef.current, paletteRef.current)
        clientLib('epub-pagination').wrapTables(documentNode)
        displayedChapterRef.current = { document: documentNode, chapter: chapterRef.current }
        // Paint the chapter's annotations before the first sentence arrives.
        repaintHighlights(documentNode)
        if (typeof documentNode.__bsBound !== 'boolean') {
          documentNode.__bsBound = true
          documentNode.addEventListener('click', (event) => {
            setSelectionMenu((current) => (current === null ? current : null))
            const target = event.target
            const link = target && typeof target.closest === 'function' ? target.closest('a') : null
            if (!link) return
            const chapterValue = link.getAttribute('data-bb-chapter')
            if (chapterValue !== null) {
              event.preventDefault()
              goTo(Number(chapterValue) || 0, link.getAttribute('data-bb-anchor') || '', 0)
              return
            }
            const hrefValue = link.getAttribute('href') || ''
            if (hrefValue.startsWith('#')) {
              event.preventDefault()
              const id = hrefValue.slice(1)
              if (id) goTo(chapterRef.current, id, 0)
              return
            }
            if (link.getAttribute('data-bb-external') === 'true') {
              event.preventDefault()
              const href = link.getAttribute('href')
              if (href) window.open(href, '_blank', 'noopener,noreferrer')
            }
          })
          // A selection gets the reader's own menu: the desktop menu only knows
          // Copy, and the extra actions need the chapter text and read-aloud.
          documentNode.addEventListener('contextmenu', (event) => {
            const selection = typeof windowNode.getSelection === 'function' ? windowNode.getSelection() : null
            const text = selection === null ? '' : String(selection).trim()
            if (text === '') {
              setSelectionMenu((current) => (current === null ? current : null))
              return
            }
            event.preventDefault()
            // Capture the anchor while the selection is still live: the menu
            // click must not depend on the iframe selection surviving the click.
            const anchor = annotationAnchorForSelection(documentNode, selection, chapterRef.current)
            const liveFrame = frameRef.current
            const host = menuHostRef.current
            const frameRect = liveFrame === null ? null : liveFrame.getBoundingClientRect()
            const hostRect = host === null ? null : host.getBoundingClientRect()
            if (frameRect === null || hostRect === null) {
              setSelectionMenu({ text, anchor, x: 12, y: 12 })
              return
            }
            // Anchor the menu at the pointer, not at the sentence: the user
            // right-clicked a specific place and expects the menu there.
            setSelectionMenu({
              text,
              anchor,
              x: Math.round(frameRect.left - hostRect.left + event.clientX),
              y: Math.round(frameRect.top - hostRect.top + event.clientY),
            })
          })
        }
        frameCleanupRef.current?.()
        const unbind = bindPageGestures(documentNode, wheelBurst, direction => turnPageRef.current(direction))
        const onKeyDown = event => {
          if (event.key === 'Escape' && !event.defaultPrevented) {
            const exit = frame.closest('.bs-reader-focus')?.querySelector('[data-exit-focus]')
            if (exit) { event.preventDefault(); exit.click() }
          } else pageShortcut(event, turnPageRef.current)
        }
        documentNode.addEventListener('keydown', onKeyDown)
        const boundChapter = chapterRef.current
        restoringRef.current = false
        layoutPagedFrame(frame, {
          locator: pendingLocatorRef.current,
          annotation: targetAnnotationRef.current,
          targetAnchor: anchorRef.current,
          targetRatio: pendingRatioRef.current,
          save: true,
        })
        pendingLocatorRef.current = ''
        targetAnnotationRef.current = null
        let disposed = false
        const refresh = () => {
          if (!disposed && frame.contentDocument === documentNode) {
            layoutPagedFrame(frame, { restoreAnchor: true, save: true })
            if (highlightFallbackRef.current) {
              const range = speechRangeRef.current
              if (range !== null && documentNode.contains(range.startContainer)) paintSpeechGlass(documentNode, range)
            }
          }
        }
        documentNode.fonts?.addEventListener('loadingdone', refresh)
        documentNode.fonts?.ready.then(() => refresh()).catch(() => undefined)
        for (const image of documentNode.querySelectorAll('img')) {
          if (!image.complete) image.addEventListener('load', refresh, { once: true })
        }
        const settleTimer = setTimeout(refresh, 280)
        let pagedResizeTimer = 0
        let pagedObserver = null
        const schedulePagedResize = () => {
          if (pagedResizeTimer !== 0) clearTimeout(pagedResizeTimer)
          pagedResizeTimer = setTimeout(() => {
            pagedResizeTimer = 0
            if (frame.contentDocument === documentNode) {
              layoutPagedFrame(frame, { restoreAnchor: true, save: true })
            }
          }, 150)
        }
        if (typeof ResizeObserver !== 'undefined') {
          pagedObserver = new ResizeObserver(schedulePagedResize)
          pagedObserver.observe(documentNode.documentElement)
        }
        windowNode.addEventListener('resize', schedulePagedResize)
        frameCleanupRef.current = () => {
          unbind()
          documentNode.removeEventListener('keydown', onKeyDown)
          disposed = true
          documentNode.fonts?.removeEventListener('loadingdone', refresh)
          if (chapterRef.current === boundChapter) saveEpubProgress(boundChapter, scrollRatioRef.current, true, positionRatioRef.current)
          clearTimeout(settleTimer)
          if (pagedResizeTimer !== 0) clearTimeout(pagedResizeTimer)
          if (pagedObserver !== null) pagedObserver.disconnect()
          windowNode.removeEventListener('resize', schedulePagedResize)
        }
      }, [clearDisplayedHighlights, goTo, layoutPagedFrame, repaintHighlights, saveEpubProgress])

      // Recolour in place. Keeping colour out of typography and pagination
      // prevents a theme switch from saving progress or changing a selection.
      useLayoutEffect(() => {
        paletteRef.current = palette
        const doc = frameRef.current?.contentDocument
        if (!doc?.documentElement) return
        paintFrameColors(doc, palette)
        repaintHighlights(doc)
      }, [palette, repaintHighlights])

      useEffect(() => {
        const frame = frameRef.current
        const documentNode = frame && frame.contentDocument
        if (!documentNode) return
        paintFrame(documentNode, settings, paletteRef.current)
        repaintHighlights(documentNode)
        layoutPagedFrame(frame, { restoreAnchor: true, save: true })
        let cancelled = false
        if (documentNode.fonts?.ready) documentNode.fonts.ready.then(() => {
          if (!cancelled && frame.contentDocument === documentNode) layoutPagedFrame(frame, { restoreAnchor: true, save: true })
        }).catch(() => undefined)
        return () => { cancelled = true }
      }, [settings, layoutPagedFrame, repaintHighlights])

      // Creating or deleting an annotation must repaint without a page turn.
      // The array identity only changes when the Host state actually stores a
      // new annotation list, so progress saves do not trigger a repaint.
      const annotationList = readerState.state !== null && Array.isArray(readerState.state.annotations) ? readerState.state.annotations : null
      useEffect(() => {
        const frame = frameRef.current
        const documentNode = frame && frame.contentDocument
        if (documentNode) repaintHighlights(documentNode)
      }, [annotationList, repaintHighlights])

      useLayoutEffect(() => {
        if (status !== 'ready') return undefined
        const node = frameWrapRef.current
        if (node === null || typeof ResizeObserver === 'undefined') return undefined
        let timer = 0
        const observer = new ResizeObserver(() => {
          if (timer !== 0) clearTimeout(timer)
          timer = setTimeout(() => {
            timer = 0
            const frame = frameRef.current
            if (frame !== null) {
              layoutPagedFrame(frame, { restoreAnchor: true, save: true })
            }
          }, 160)
        })
        observer.observe(node)
        return () => {
          observer.disconnect()
          if (timer !== 0) clearTimeout(timer)
        }
      }, [status, layoutPagedFrame])

      useEffect(() => {
        if (status !== 'ready') return undefined
        const timer = setTimeout(() => {
          const frame = frameRef.current
          if (frame !== null) {
            layoutPagedFrame(frame, { restoreAnchor: true, save: true })
          }
        }, 180)
        return () => clearTimeout(timer)
      }, [tocOpen, status, layoutPagedFrame])

      useLayoutEffect(() => {
        if (status !== 'ready') return undefined
        const frame = frameRef.current
        if (frame === null) return undefined
        const measure = () => {
          setFrameSize((previous) => {
            const { width, height } = frame.getBoundingClientRect()
            return previous.width === width && previous.height === height ? previous : { width, height }
          })
        }
        measure()
        if (typeof ResizeObserver === 'undefined') return undefined
        const observer = new ResizeObserver(measure)
        observer.observe(frame)
        return () => observer.disconnect()
      }, [status, chapter])

      useEffect(() => {
        if (
          status !== 'ready' ||
          data === null ||
          epubModule === null ||
          frameSize.width <= 0 ||
          frameSize.height <= 0
        ) {
          setBookPageCounts(null)
          return undefined
        }
        const probe = probeFrameRef.current
        if (probe === null) return undefined
        probe.style.width = `${frameSize.width}px`
        probe.style.height = `${frameSize.height}px`
        const token = ++probeTokenRef.current
        const pagination = clientLib('epub-pagination')
        // Keep the last complete count while measuring its replacement. Switching
        // to chapter-only labels can wrap a narrow toolbar, resize the frame,
        // and restart measurement indefinitely. Initial/mode changes reset above.
        let cancelled = false
        let index = 0
        const counts = []
        const measureChapter = () => {
          if (cancelled || token !== probeTokenRef.current) return
          if (index >= data.chapters.length) {
            if (token === probeTokenRef.current) setBookPageCounts(counts.slice())
            return
          }
          let html = ''
          try {
            html = epubModule.renderChapterHtml({
              data,
              chapterIndex: index,
              resourceIndex,
              imageCache: imageCacheRef.current,
              readingCss: READING_CSS,
              tooLargeText: t('chapterTooLarge'),
            })
          } catch {
            html = '<!doctype html><html><body></body></html>'
          }
          probe.onload = async () => {
            if (cancelled || token !== probeTokenRef.current) return
            const documentNode = probe.contentDocument
            const windowNode = probe.contentWindow
            let pages = 1
            try {
              if (documentNode && windowNode && documentNode.body) {
                paintFrame(documentNode, settingsRef.current, paletteRef.current)
                pagination.wrapTables(documentNode)
                pagination.configurePagedColumns(documentNode, settingsRef.current.pageSpread)
                // Match visible-frame pagination after font metrics and layout
                // have settled, including newly selected native font faces.
                if (documentNode.fonts) await documentNode.fonts.ready
                await new Promise(resolve => requestAnimationFrame(resolve))
                if (cancelled || token !== probeTokenRef.current || probe.contentDocument !== documentNode) return
                pagination.configurePagedColumns(documentNode, settingsRef.current.pageSpread)
                const info = pagination.pagedMetrics(documentNode, windowNode)
                if (info !== null) pages = info.pages
              }
            } catch {
              pages = 1
            }
            if (cancelled || token !== probeTokenRef.current) return
            counts.push(pages)
            index += 1
            setTimeout(measureChapter, 0)
          }
          probe.srcdoc = html
        }
        // The visible page reacts immediately. Wait for a pause in slider
        // input before restarting the much more expensive whole-book probe.
        const timer = setTimeout(measureChapter, 160)
        return () => {
          clearTimeout(timer)
          cancelled = true
          probe.onload = null
        }
      }, [settings, status, data, epubModule, resourceIndex, frameSize.width, frameSize.height, t])

      const percent = data === null ? 0 : metrics.percentFor(chapter, scrollRatio)
      const storedBookmarks = readerState.state?.bookmarks
      const bookmarks = Array.isArray(storedBookmarks) ? storedBookmarks : []
      const annotations = readerState.state && Array.isArray(readerState.state.annotations) ? readerState.state.annotations : []
      const currentBookmark = bookmarks.find((bookmark) => bookmark?.id === currentBookmarkId)
      const chapterTocLabel = activeSection?.chapterIndex === chapter ? activeSection.label : chapterLabel(t, chapter)

      useLayoutEffect(() => {
        updateCurrentBookmark(frameRef.current?.contentDocument)
      }, [storedBookmarks, updateCurrentBookmark])

      const toggleBookmark = useCallback(() => {
        const documentNode = frameRef.current?.contentDocument
        if (status !== 'ready' || displayedChapterRef.current?.chapter !== chapter || displayedChapterRef.current.document !== documentNode) return
        if (currentBookmark) {
          readerState.editMark('bookmarks', currentBookmark.id)
          return
        }
        const anchor = pageAnchorRef.current
        const locator = clientLib('epub-location').encodePageLocator(anchor, documentNode.body)
        const textIndex = clientLib('text-index')
        const precise = locator && data?.sourceRevision && data.chapters[chapter]
        const textOffset = precise && textIndex
          ? textIndex.textOffsetForAnchor(textIndex.buildSpeechIndex(documentNode).entries, anchor)
          : undefined
        const ratio = Math.min(1, Math.max(0, scrollRatioRef.current))
        const bookmarkPercent = metrics.percentFor(chapter, ratio)
        const label = `${chapterTocLabel} · ${Math.round(bookmarkPercent * 100)}%`
        const bookmark = {
          id: newBookmarkId(),
          label,
          format: 'epub',
          chapterIndex: chapter,
          scrollRatio: positionRatioRef.current,
          anchor: anchorRef.current || '',
          ...(precise ? { pageLocator: locator, locatorRevision: data.sourceRevision, chapterPath: data.chapters[chapter].path, textOffset } : {}),
          percent: bookmarkPercent,
          createdAt: Date.now(),
        }
        readerState.editMark('bookmarks', bookmark.id, bookmark)
        setAsideTab('bookmarks')
      }, [chapter, chapterTocLabel, currentBookmark, data, metrics, readerState.editMark, status])

      const jumpToBookmark = useCallback((bookmark) => {
        const index = bookmark.chapterIndex || 0
        const locator = clientLib('epub-location').matchingPageLocator(bookmark, data?.chapters[index], data?.sourceRevision)
        goTo(index, bookmark.anchor || '', Number(bookmark.scrollRatio) || 0, null, locator)
      }, [data, goTo])

      // Style edits save the whole settings object (state.settings.annotationStyle
      // is additive on the Host) without replacing the reader settings state, so
      // dragging a slider never triggers the paged layout effect.
      const saveAnnotationStyle = useCallback((patch) => {
        const next = normalizeAnnotationStyleValue({ ...annotationStyleRef.current, ...patch })
        annotationStyleRef.current = next
        setAnnotationStyle(next)
        settingsRef.current = { ...settingsRef.current, annotationStyle: next }
        readerState.save({ settings: settingsRef.current })
      }, [readerState.save])

      // Create the annotation from the context-menu selection with the current
      // style. fromSelection() returns null for a selection that could not be
      // anchored: the menu disables those actions, so this is a last guard.
      // `hasSameAnchor` replaces an annotation of the same type on the exact
      // same span instead of stacking duplicates (§4.1).
      const createAnnotation = useCallback((type) => {
        const module = clientLib('annotations')
        if (module === null || selectionMenu === null || !selectionMenu.anchor) return
        const style = { ...annotationStyleRef.current, mode: type }
        const annotation = module.fromSelection({ ...selectionMenu.anchor, style })
        if (annotation === null) return
        readerState.editMark('annotations', annotation.id, annotation)
      }, [readerState, selectionMenu])

      const onSeekProgress = useCallback(
        (value) => {
          if (data === null) return
          const target = metrics.chapterAt(value)
          goTo(target.index, '', target.ratio)
        },
        [data, goTo, metrics],
      )

      useEffect(() => {
        if (status !== 'ready') return undefined
        const onKeyDown = event => pageShortcut(event, turnPage)
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [status, turnPage])

      // Use the same page counts for the displayed range and the jump field.
      // During pagination only the visible chapter has reliable coordinates.
      const pagination = (() => {
        if (!data || status !== 'ready') return null
        const complete = Array.isArray(bookPageCounts) && bookPageCounts.length === data.chapters.length &&
          bookPageCounts.every(value => Number.isInteger(value) && value > 0)
        const counts = complete ? bookPageCounts : [Math.max(1, pageCount)]
        const before = complete ? counts.slice(0, chapter).reduce((sum, value) => sum + value, 0) : 0
        const total = counts.reduce((sum, value) => sum + value, 0)
        const current = before + pageIndex + 1
        const end = before + Math.min(pageIndex + pageColumns, pageCount)
        const key = complete ? (end > current ? 'pageRangeOf' : 'pageOf') : (end > current ? 'pageRangeOfChapter' : 'pageOfChapter')
        return {
          current, total, local: !complete, turn: turnPage,
          label: t(key, end > current ? { current, end, total } : { current, total }),
          first: pageIndex <= 0 && chapter <= 0,
          last: pageIndex + pageColumns >= pageCount && chapter >= data.chapters.length - 1,
          jump: page => {
            let index = 0
            while (page > counts[index]) page -= counts[index++]
            goTo(complete ? index : chapter, '', (page - 1) / Math.max(1, counts[index] - 1))
          },
        }
      })()
      const closeDiscussion = () => { discussionClickRef.current = false; setDiscussionState(null) }
      const discussPage = () => {
        if (discussionClickRef.current) return
        discussionClickRef.current = true
        const pending = discussion?.bridge?.pending
        if (pending) { setDiscussionState({ snapshot: pending.snapshot, captureError: '' }); return }
        try {
          if (!data?.sourceRevision) throw new Error(t('discussionSourceUnavailable'))
          if (!snapshotModule) throw new Error(t('discussionCaptureUnavailable', { message: snapshotLoadError || t('discussionUnavailable') }))
          const doc = frameRef.current?.contentDocument
          const entry = data.chapters[chapter]
          if (!doc?.body || !entry || restoringRef.current || displayedChapterRef.current?.document !== doc || displayedChapterRef.current?.chapter !== chapter) throw new Error(t('discussionPageNotReady'))
          // Capture synchronously, before showing a dialog or awaiting a workspace.
          // The snapshot module returns frozen nested JSON; the id seals this click.
          const captureInput = {
            document: doc,
            book: { id: book.id, title: book.title || data.title || '', author: book.author || data.author || '' },
            chapter: { path: entry.path, label: entry.label || chapterLabel(t, chapter) },
            sourceRevision: data.sourceRevision,
            pageMode: 'paged',
            pageLabel: pagination?.label || '',
          }
          const snapshotId = crypto.randomUUID()
          const { fontFamily, fontSize, lineHeight } = settingsRef.current
          const typography = Object.freeze({
            fontFamily: ['sans', 'mono'].includes(fontFamily) ? fontFamily : 'serif',
            fontSize: Math.min(30, Math.max(12, Math.round(fontSize || 19))),
            lineHeight: Math.min(2.5, Math.max(1.2, lineHeight || 1.85)),
          })
          const scope = readDiscussionScope(discussionWorkspace)
          let captured = snapshotModule.captureReadingSnapshot(captureInput)
          let snapshot = Object.freeze({ ...captured, snapshotId, typography, scope })
          const encoder = new TextEncoder()
          const maximum = 256 * 1024
          if (encoder.encode(JSON.stringify(snapshot)).length > maximum) {
            // Reserve room for our identity without editing exact text segments.
            // This bounded second capture is synchronous in the same click/layout.
            captured = snapshotModule.captureReadingSnapshot({ ...captureInput, maxCharacters: 4000 })
            snapshot = Object.freeze({ ...captured, snapshotId, typography, scope })
          }
          if (encoder.encode(JSON.stringify(snapshot)).length > maximum) throw new Error(t('discussionTooLarge'))
          const preferred = typeof discussionWorkspace === 'string' ? discussionWorkspace : ''
          const presetExists = preferred !== '' && Array.isArray(workspaces) && workspaces.some((item) => item && item.workspaceId === preferred)
          if (presetExists && discussion && typeof discussion.start === 'function') {
            setDiscussionState(null)
            setDirectBusy(true)
            discussion.start({ workspaceId: preferred, snapshot }).then((outcome) => {
              setDirectBusy(false)
              if (!outcome?.opened) setDiscussionState({ snapshot, captureError: '', initialCompleted: true })
            }, (failure) => {
              setDirectBusy(false)
              setDiscussionState({ snapshot, captureError: '', startError: failure instanceof Error ? failure.message : String(failure) })
            })
            return
          }
          setDiscussionState({ snapshot, captureError: '' })
        } catch (failure) {
          setDiscussionState({ snapshot: null, captureError: failure instanceof Error ? failure.message : String(failure) })
        }
      }
      const controls = []
      controls.push(h('button', {
        key: 'discuss', type: 'button', className: 'bs-icon-button', onClick: discussPage,
        disabled: status !== 'ready' || directBusy, 'aria-busy': directBusy,
        title: t('discussPage'), 'aria-label': t('discussPage'), 'aria-haspopup': 'dialog',
      }, directBusy ? h(Spinner, { small: true }) : h('img', {
        className: 'bs-discuss-glyph', src: resourceUrl(base, `${ASSET_ROOT}/discuss-page.png`),
        alt: '', draggable: false, style: { filter: palette.scheme === 'dark' ? 'invert(1)' : undefined },
      })))
      const navigationToggle = h('button', {
        type: 'button',
        className: 'bs-icon-button',
        onClick: () => {
          try { localStorage.setItem(TOC_STORAGE_KEY, tocOpen ? 'closed' : 'open') } catch {}
          setTocOpen(!tocOpen)
        },
        'aria-expanded': tocOpen,
        'aria-controls': tocOpen ? 'bs-epub-navigation' : undefined,
        'aria-pressed': tocOpen,
        title: t('toc'),
        'aria-label': t('toc'),
      }, h(ListIcon, { size: 23 }))
      controls.push(
        h(
          'button',
          {
            key: 'bookmark',
            type: 'button',
            className: 'bs-icon-button',
            onClick: toggleBookmark,
            'aria-pressed': Boolean(currentBookmark),
            disabled: status !== 'ready',
            title: currentBookmark ? t('removeBookmark') : t('addBookmark'),
            'aria-label': currentBookmark ? t('removeBookmark') : t('addBookmark'),
          },
          h(BookmarkIcon, { size: 21, filled: Boolean(currentBookmark) }),
        ),
      )
      // Annotation style button, directly right of the bookmark button (§5).
      controls.push(
        h(
          'button',
          {
            key: 'annotation',
            'data-panel': 'annotation',
            type: 'button',
            className: 'bs-icon-button',
            onClick: () => {
              setSelectionMenu(null)
              setSettingsOpen(false)
              setAnnotationOpen((value) => !value)
            },
            'aria-pressed': annotationOpen,
            'aria-expanded': annotationOpen,
            disabled: status !== 'ready' || clientLib('annotations') === null,
            title: t('annotationStyle'),
            'aria-label': t('annotationStyle'),
          },
          h(MarkerIcon, { size: 18 }),
        ),
      )
      controls.push(h('span', { key: 'div1', className: 'bs-divider' }))
      controls.push(
        h(
          'button',
          {
            key: 'settings',
            'data-panel': 'settings',
            type: 'button',
            className: 'bs-icon-button',
            onClick: () => {
              setAnnotationOpen(false)
              setSettingsOpen((value) => !value)
            },
            'aria-expanded': settingsOpen,
            'aria-pressed': settingsOpen,
            title: t('readingSettings'),
            'aria-label': t('readingSettings'),
          },
          svgIcon(20, [
            h('path', { key: 'A', d: 'M2.5 18 7.4 5.5 12.3 18M4.2 13.7h6.4' }),
            h('path', { key: 'a', d: 'M15 10.5c2.7-2.1 6.4-1.2 6.4 2v5.4m0-4.6c-2.8-.8-7.2-.3-7.1 2.4.1 3 4.7 3.6 7.1.4' }),
          ]),
        ),
      )
      const sub =
        data === null || status !== 'ready'
          ? undefined
          : `${data.author || t('unknownAuthor')} · ${(sectionsByChapter.get(chapter)?.length > 1 ? chapterTocLabel : t('chapterOf', { current: chapter + 1, total: data.chapters.length }))}`

      const speechLanguage = useMemo(() => epubSpeechLanguage(data), [data])
      const readAloud = useReadAloud({ base, t, language: speechLanguage })

      const waitForSpeechChapter = useCallback(async (index, previousDocument) => {
        const deadline = Date.now() + 4000
        while (Date.now() < deadline) {
          const frame = frameRef.current
          const documentNode = frame && frame.contentDocument
          const body = documentNode && documentNode.body
          const replaced = previousDocument === null || previousDocument === undefined || documentNode !== previousDocument
          if (replaced && body !== null && body !== undefined && chapterRef.current === index && (body.innerText || '').trim() !== '') {
            return documentNode
          }
          await new Promise((resolve) => setTimeout(resolve, 80))
        }
        throw new Error(t('ttsChapterTimeout'))
      }, [t])

      const createSpeechDriver = useCallback(() => {
        if (data === null) return null
        const chapters = data.chapters
        const modulePromise = loadTtsSentences(base)

        const batchForChapter = async (index, previousDocument = null) => {
          const module = await modulePromise
          const textIndex = clientLib('text-index')
          if (textIndex === null) throw new Error(t('ttsFailed'))
          const documentNode = await waitForSpeechChapter(index, previousDocument)
          const frame = frameRef.current
          const windowNode = frame && frame.contentWindow
          if (!windowNode) return []
          const { rangePage } = clientLib('epub-pagination')
          const sentences = module.splitSentences(documentNode.body.innerText || '')
          const entries = textIndex.buildSpeechBatches(documentNode, sentences)
          const startPage = pageIndexRef.current
          const start = entries.findIndex((entry) => {
            const page = rangePage(documentNode, windowNode, entry.range)
            return page !== null && page >= startPage
          })
          return entries.slice(Math.max(0, start)).map((entry) => ({
            text: entry.text,
            enter: async () => {
              if (entry.range === null) return
              const frameNode = frameRef.current
              const currentDocument = frameNode && frameNode.contentDocument
              if (currentDocument !== documentNode) return
              speechRangeRef.current = entry.range
              // Paint after the page turn settles so the inversion (or
              // the fallback marker band) matches the final line boxes.
              const paint = () => {
                const live = frameRef.current
                if (!live || live.contentDocument !== documentNode) return
                repaintHighlights(documentNode)
              }
              const page = rangePage(documentNode, windowNode, entry.range)
              if (page !== null && page > pageIndexRef.current) {
                layoutPagedFrame(frameNode, { targetPage: page, save: true })
              }
              windowNode.requestAnimationFrame(paint)
            },
            // Select without moving the reader: only paint when the sentence
            // already sits on the visible page.
            preview: async () => {
              if (entry.range === null) return
              const frameNode = frameRef.current
              const currentDocument = frameNode && frameNode.contentDocument
              if (currentDocument !== documentNode) return
              const page = rangePage(documentNode, windowNode, entry.range)
              if (page === null || page !== pageIndexRef.current) return
              speechRangeRef.current = entry.range
              windowNode.requestAnimationFrame(() => {
                const live = frameRef.current
                if (!live || live.contentDocument !== documentNode) return
                repaintHighlights(documentNode)
              })
            },
          }))
        }

        return {
          current: () => batchForChapter(chapterRef.current),
          advance: async () => {
            const next = chapterRef.current + 1
            if (next >= chapters.length) return null
            const frame = frameRef.current
            const previousDocument = frame && frame.contentDocument
            goTo(next, '', 0)
            return batchForChapter(next, previousDocument)
          },
        }
      }, [base, data, goTo, layoutPagedFrame, repaintHighlights, t, waitForSpeechChapter])

      const startReadAloud = useCallback(() => {
        const driver = createSpeechDriver()
        if (driver !== null) void readAloud.start(driver)
      }, [createSpeechDriver, readAloud])

      const previewReadAloud = useCallback(() => {
        const driver = createSpeechDriver()
        if (driver !== null) void readAloud.preview(driver)
      }, [createSpeechDriver, readAloud])

      // Bookmark / annotation panel model: merge, sort, search and counts live in
      // assets/lib/reading-list.mjs. The reader supplies chapter labels and
      // resolves bookmark positions into the chapter text.
      const readingListLib = clientLib('reading-list')
      const chapterAnchorOffsets = useMemo(() => {
        const chapters = new Map()
        return (index) => {
          if (chapters.has(index)) return chapters.get(index)
          const chapter = data?.chapters[index]
          if (!chapter || epubModule === null) return null
          const textIndex = clientLib('text-index')
          if (textIndex === null) return null
          const anchors = new Map()
          try {
            const html = epubModule.renderChapterHtml({
              data, chapterIndex: index, resourceIndex, imageCache: imageCacheRef.current,
              readingCss: '', tooLargeText: t('chapterTooLarge'),
            })
            const doc = new DOMParser().parseFromString(html, 'text/html')
            const { entries } = textIndex.buildSpeechIndex(doc)
            for (const element of doc.body.querySelectorAll('[id]')) {
              if (!anchors.has(element.id)) anchors.set(element.id, textIndex.textOffsetForAnchor(entries, { element }))
            }
          } catch {
            // A broken chapter still has its estimated length for legacy bookmarks.
          }
          chapters.set(index, anchors)
          return anchors
        }
      }, [data, epubModule, resourceIndex, t])

      const positionForBookmark = useCallback((bookmark) => {
        if (data === null || bookmark.format === 'pdf') return undefined
        const index = bookmark.chapterIndex
        const locator = clientLib('epub-location').matchingPageLocator(bookmark, data.chapters[index], data.sourceRevision)
        if (locator && Number.isSafeInteger(bookmark.textOffset) && bookmark.textOffset >= 0) return bookmark.textOffset
        const ratio = Math.min(1, Math.max(0, Number(bookmark.scrollRatio) || 0))
        const offset = bookmark.anchor ? chapterAnchorOffsets(index)?.get(decodeAnchor(bookmark.anchor)) : undefined
        return offset ?? Math.round(ratio * metrics.textLengthFor(index))
      }, [chapterAnchorOffsets, data, metrics])

      const chapterLabels = useMemo(() => {
        const boundaries = new Map()
        return (index, mark) => {
          const entries = sectionsByChapter.get(index)
          if (!entries?.length) return ''
          if (entries.length === 1) return entries[0].label
          const generic = entries.find(entry => !entry.anchor)?.label || chapterLabel(t, index)
          if (!Number.isInteger(mark?.start)) {
            return entries.find(entry => entry.anchor && entry.anchor === mark?.anchor)?.label || generic
          }
          // Old and new highlights use the same offsets into the rendered text.
          // Index only chapters with both a saved mark and multiple TOC entries.
          if (!boundaries.has(index)) {
            const offsets = chapterAnchorOffsets(index)
            if (offsets === null) return generic
            const starts = []
            for (const entry of entries) {
              const offset = entry.anchor && offsets.get(decodeAnchor(entry.anchor))
              if (Number.isInteger(offset)) starts.push({ offset, label: entry.label })
            }
            boundaries.set(index, starts.sort((a, b) => a.offset - b.offset))
          }
          return boundaries.get(index).findLast(entry => entry.offset <= mark.start)?.label || generic
        }
      }, [chapterAnchorOffsets, sectionsByChapter, t])
      const readingMerged = useMemo(() => {
        if (readingListLib === null) return []
        return readingListLib.mergeReadingItems({
          bookmarks,
          annotations,
          chapterLabels,
          positionForBookmark,
          pageLabel: (page) => t('pageLabel', { number: page }),
        })
      }, [annotations, bookmarks, chapterLabels, positionForBookmark, readingListLib, t])
      const readingItems = useMemo(() => {
        if (readingListLib === null) return []
        return readingListLib.sortReadingItems(readingListLib.filterReadingItems(readingMerged, readingQuery), readingSort)
      }, [readingListLib, readingMerged, readingQuery, readingSort])
      const readingCounts = useMemo(() => {
        if (readingListLib === null) return { total: 0, bookmark: 0, highlight: 0, underline: 0 }
        return readingListLib.countReadingItems(readingMerged)
      }, [readingListLib, readingMerged])
      const visibleToc = useMemo(() => {
        const query = tocQuery.trim().toLocaleLowerCase()
        return query ? toc.filter(entry => entry.label.toLocaleLowerCase().includes(query)) : toc
      }, [toc, tocQuery])
      const readingTabCount = readingListLib !== null ? readingCounts.total : bookmarks.length

      return h(
        ReaderShell,
        {
          t,
          base,
          book,
          readerTheme,
          onBack: exitReader,
          readerState,
          navigationToggle,
          controls,
          pagination,
          dismissTools: () => { setAnnotationOpen(false); setSettingsOpen(false) },
          state: sub,
          progress: status === 'ready' && data !== null ? { percent, onSeek: onSeekProgress } : undefined,
          speech: { readAloud, start: startReadAloud, preview: previewReadAloud, clearHighlight: clearSpeechHighlight },
        },
        status === 'loading'
          ? h(ReaderState, { message: t('parsing') })
          : status === 'error'
            ? h(ReaderState, {
                error: true,
                message: t('openFailed', { message: error }),
                onRetry: () => setAttempt((value) => value + 1),
                retryLabel: t('retry'),
              })
            : h(
                React.Fragment,
                null,
                h(
                'div',
                { ref: menuHostRef, className: 'bs-epub-body', style: { backgroundColor: palette.bg === 'transparent' ? 'var(--dsw-alias-bg-base)' : palette.bg } },
                tocOpen && h('div', { className: 'bs-toc-shade', onClick: dismissCompactToc }),
                tocOpen
                  ? h(
                      'aside',
                      { id: 'bs-epub-navigation', className: 'bs-epub-toc', 'aria-label': t('asideLabel') },
                      h(
                        'div',
                        { className: 'bs-aside-tabs', role: 'tablist' },
                        h(
                          'button',
                          {
                            type: 'button',
                            role: 'tab',
                            className: 'bs-aside-tab',
                            'aria-selected': asideTab === 'toc',
                            onClick: () => setAsideTab('toc'),
                          },
                          `${t('tocTab')} (${toc.length})`,
                        ),
                        h(
                          'button',
                          {
                            type: 'button',
                            role: 'tab',
                            className: 'bs-aside-tab',
                            'aria-selected': asideTab === 'bookmarks',
                            onClick: () => setAsideTab('bookmarks'),
                          },
                          `${t('bookmarksAnnotationsTab')} (${readingTabCount})`,
                        ),
                      ),
                      asideTab === 'toc' && h('input', {
                        type: 'search', className: 'bs-reading-search bs-toc-search',
                        'aria-label': t('searchToc'), placeholder: t('searchToc'), value: tocQuery,
                        onChange: event => setTocQuery(event.target.value),
                        onKeyDown: event => {
                          if (event.key === 'Escape') { event.preventDefault(); setTocQuery('') }
                          if (!event.nativeEvent.isComposing && event.key === 'Enter' && visibleToc.length) {
                            goTo(visibleToc[0].chapterIndex, visibleToc[0].anchor, 0)
                            dismissCompactToc()
                          }
                        },
                      }),
                      h(
                        'div',
                        { className: 'bs-aside-scroll' },
                        asideTab === 'toc' && !visibleToc.length && tocQuery.trim() && h('div', { className: 'bs-bookmark-empty' }, t('noChapterMatch')),
                        asideTab === 'toc'
                        ? visibleToc.map((entry, index) =>
                            h(
                              'button',
                              {
                                key: `${entry.chapterIndex}-${entry.anchor}-${index}`,
                                type: 'button',
                                className: 'bs-toc-label',
                                style: { paddingLeft: `${8 + Math.min(5, entry.depth) * 12}px` },
                                'aria-current': entry === activeSection ? 'true' : undefined,
                                onClick: () => { goTo(entry.chapterIndex, entry.anchor, 0); dismissCompactToc() },
                                title: entry.label,
                              },
                              entry.label,
                            ),
                          )
                        : h(
                            React.Fragment,
                            null,
                            h(
                              'div',
                              { className: 'bs-reading-tools' },
                              h(
                                'select',
                                {
                                  className: 'bs-reading-sort',
                                  'aria-label': t('readingSort'),
                                  title: t('readingSort'),
                                  value: readingSort,
                                  onChange: (event) => setReadingSort(event.target.value),
                                },
                                h('option', { value: 'position' }, t('readingSortPosition')),
                                h('option', { value: 'recent' }, t('readingSortRecent')),
                                h('option', { value: 'kind' }, t('readingSortKind')),
                              ),
                              h('input', {
                                type: 'search',
                                className: 'bs-reading-search',
                                'aria-label': t('readingSearch'),
                                placeholder: t('readingSearchPlaceholder'),
                                value: readingQuery,
                                onChange: (event) => setReadingQuery(event.target.value),
                              }),
                            ),
                            readingListLib !== null
                              ? h(ReadingList, {
                                  t,
                                  items: readingItems,
                                  emptyLabel: readingQuery.trim() === '' ? t('noReadingItems') : t('noReadingMatches'),
                                  onSelect: (item) => {
                                    const source = item.source || {}
                                    dismissCompactToc()
                                    if (item.kind === 'bookmark') jumpToBookmark(source)
                                    else goTo(item.chapterIndex || 0, source.anchor || '', 0, source)
                                  },
                                  onDelete: (item) => {
                                    const source = item.source || {}
                                    if (item.kind === 'bookmark') {
                                      readerState.editMark('bookmarks', source.id)
                                      return
                                    }
                                    readerState.editMark('annotations', source.id)
                                  },
                                })
                              : h(BookmarksList, {
                                  t,
                                  bookmarks,
                                  onSelect: bookmark => { jumpToBookmark(bookmark); dismissCompactToc() },
                                  onDelete: (bookmark) => readerState.editMark('bookmarks', bookmark.id),
                                }),
                          ),
                      ),
                    )
                  : null,
                h(
                  'div',
                  { ref: frameWrapRef, className: 'bs-epub-frame-wrap' },
                  h('iframe', {
                    key: `chapter-${chapter}`,
                    ref: frameRef,
                    className: 'bs-epub-frame',
                    sandbox: 'allow-same-origin',
                    srcDoc: chapterHtml,
                    onLoad: onFrameLoad,
                    title: `${book.title} — ${chapterLabel(t, chapter)}`,
                  }),
                ),
                h('iframe', {
                  ref: probeFrameRef,
                  className: 'bs-epub-probe',
                  sandbox: 'allow-same-origin',
                  title: '',
                  'aria-hidden': 'true',
                  tabIndex: -1,
                }),
                selectionMenu !== null
                  ? h(SelectionMenu, {
                      t,
                      menu: selectionMenu,
                      onClose: () => setSelectionMenu(null),
                      onCopy: () => {
                        void copyText(selectionMenu.text)
                      },
                      onCopyCite: () => {
                        void copyText(`${selectionMenu.text}\n— ${book.title} · ${chapterLabel(t, chapter)}`)
                      },
                      onSpeak: () => {
                        void readAloud.speakText(selectionMenu.text)
                      },
                      onHighlight: () => createAnnotation('highlight'),
                      onUnderline: () => createAnnotation('underline'),
                      canAnnotate: selectionMenu.anchor !== null && clientLib('annotations') !== null,
                    })
                  : null,
                ),
                directBusy ? h(DiscussionBackdrop, null,
                  h('section', { className: 'bs-discussion-dialog', role: 'status', 'aria-live': 'polite', 'aria-label': t('discussionCreating') },
                    h('p', null, t('discussionCreating'))) ) : null,
                discussionState ? h(DiscussionDialog, { t, discussion, workspaces, preferredWorkspaceId: discussionWorkspace, ...discussionState, onClose: closeDiscussion }) : null,
                annotationOpen
                  ? h(AnnotationStyleMenu, {
                      t,
                      style: annotationStyle,
                      previewTypography: readingTypographyStyle(settings),
                      onChange: saveAnnotationStyle,
                      onClose: () => setAnnotationOpen(false),
                    })
                  : null,
                settingsOpen
                  ? h(ReaderSettingsPopover, {
                      t,
                      settings, defaults: defaultSettings, readerTheme, setReaderTheme,
                      onChange: updateSettings,
                      onClose: () => setSettingsOpen(false),
                    })
                  : null,
              ),
      )
    }

    // ===== [shelf] =====
    // Shelf dialogs, cards, the main panel and the right-sidebar helpers.

    function AppleBooksPicker({ t, base, onClose, onImported }) {
      const [query, setQuery] = useState('')
      const [books, setBooks] = useState(null)
      const [loading, setLoading] = useState(true)
      const [error, setError] = useState('')
      const [total, setTotal] = useState(0)
      const [nextOffset, setNextOffset] = useState(null)
      const [importing, setImporting] = useState('')
      const [notice, setNotice] = useState(null)
      const requestRef = useRef(0)

      const load = useCallback(
        async (searchText, offset) => {
          const request = requestRef.current + 1
          requestRef.current = request
          setLoading(true)
          setError('')
          try {
            const params = new URLSearchParams({ limit: '50' })
            if (searchText.trim() !== '') params.set('query', searchText.trim())
            if (offset > 0) params.set('offset', String(offset))
            const payload = await requestJson(base, `/apple-books?${params.toString()}`)
            if (requestRef.current !== request) return
            const page = Array.isArray(payload.books) ? payload.books : []
            setBooks((current) => (offset > 0 && Array.isArray(current) ? [...current, ...page] : page))
            setTotal(Number(payload.total) || page.length)
            setNextOffset(typeof payload.nextOffset === 'number' ? payload.nextOffset : null)
          } catch (failure) {
            if (requestRef.current !== request) return
            setError(failure instanceof TypeError ? t('serviceUnreachable') : failure instanceof Error ? failure.message : String(failure))
            setBooks([])
            setTotal(0)
            setNextOffset(null)
          } finally {
            if (requestRef.current === request) setLoading(false)
          }
        },
        [base, t],
      )

      useEffect(() => {
        const timer = setTimeout(() => {
          void load(query, 0)
        }, query === '' ? 0 : 300)
        return () => clearTimeout(timer)
      }, [query, load])

      useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          onClose()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [onClose])

      const importBook = useCallback(
        async (book) => {
          if (importing !== '' || book.imported) return
          setImporting(book.assetID)
          setNotice(null)
          try {
            const response = await fetch(
              resourceUrl(base, `${API_ROOT}/apple-books/import?assetID=${encodeURIComponent(book.assetID)}`),
              { method: 'POST' },
            )
            const payload = await parseResponse(response)
            const imported = payload && payload.book ? payload.book : book
            setNotice({
              kind: 'ok',
              text: payload && payload.duplicate ? t('appleAlreadyImported') : t('appleImported', { title: imported.title || book.title }),
            })
            if (typeof onImported === 'function') onImported(imported, Boolean(payload && payload.duplicate))
          } catch (failure) {
            setNotice({
              kind: 'error',
              text: t('appleImportFailed', { message: failure instanceof Error ? failure.message : String(failure) }),
            })
          } finally {
            setImporting('')
          }
        },
        [base, importing, onImported, t],
      )

      const results = Array.isArray(books) ? books : []
      return h(
        React.Fragment,
        null,
        h('div', { className: 'bs-apple-backdrop', onClick: onClose }),
        h(
          'div',
          {
            className: 'bs-apple-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': t('importAppleBooks'),
            onClick: (event) => event.stopPropagation(),
          },
          h(
            'header',
            { className: 'bs-apple-head' },
            h(
              'div',
              { className: 'bs-apple-heading' },
              h('h2', { className: 'bs-apple-title' }, t('importAppleBooks')),
              h('p', { className: 'bs-apple-hint' }, t('applePickerHint')),
            ),
            h(
              'button',
              { type: 'button', className: 'bs-icon-button', onClick: onClose, title: t('dismiss'), 'aria-label': t('dismiss') },
              h(CloseIcon),
            ),
          ),
          h(
            'div',
            { className: 'bs-apple-search' },
            h(SearchIcon),
            h('input', {
              type: 'text',
              className: 'bs-search-input',
              value: query,
              placeholder: t('appleSearchPlaceholder'),
              'aria-label': t('appleSearchPlaceholder'),
              autoFocus: true,
              spellCheck: false,
              onChange: (event) => setQuery(event.target.value),
              onKeyDown: (event) => {
                if (event.key === 'Escape' && query !== '') {
                  event.preventDefault()
                  event.stopPropagation()
                  setQuery('')
                }
              },
            }),
            query !== ''
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'bs-search-clear',
                    onClick: () => setQuery(''),
                    title: t('clearSearch'),
                    'aria-label': t('clearSearch'),
                  },
                  h(CloseIcon, { size: 13 }),
                )
              : null,
          ),
          notice !== null
            ? h(
                'div',
                { className: `bs-apple-notice bs-apple-notice-${notice.kind}`, role: 'status', 'aria-live': 'polite' },
                notice.text,
              )
            : null,
          h(
            'div',
            { className: 'bs-apple-list', role: 'list' },
            loading && results.length === 0
              ? h('div', { className: 'bs-apple-state' }, h(Spinner), h('span', null, t('appleLoading')))
              : error !== ''
                ? h(
                    'div',
                    { className: 'bs-apple-state bs-apple-error' },
                    h(AlertIcon, { size: 22 }),
                    h('strong', null, t('appleUnavailableTitle')),
                    h('span', null, error),
                    h('span', { className: 'bs-apple-permission' }, t('applePermissionHint')),
                  )
                : results.length === 0
                  ? h(
                      'div',
                      { className: 'bs-apple-state' },
                      h(BookIcon, { size: 24 }),
                      h('strong', null, t('appleNoBooks')),
                      h('span', null, t('appleNoBooksHint')),
                    )
                  : results.map((book) =>
                      h(
                        'div',
                        { className: 'bs-apple-row', key: book.assetID, role: 'listitem' },
                        h('span', { className: 'bs-apple-format' }, String(book.format || '').toUpperCase() === 'AUDIOBOOK' ? 'AUDIO' : String(book.format || '').toUpperCase()),
                        h(
                          'div',
                          { className: 'bs-apple-info' },
                          h('div', { className: 'bs-apple-book-title', title: book.title }, book.title),
                          h(
                            'div',
                            { className: 'bs-apple-meta' },
                            [
                              book.author || t('unknownAuthor'),
                              book.format === 'audiobook'
                                ? t('appleUnsupported')
                                : !book.sourceAvailable
                                  ? t('appleSourceUnavailable')
                                  : book.progress > 0
                                    ? t('appleProgress', { percent: Math.round(book.progress * 100) })
                                    : '',
                              book.lastOpened ? t('appleLastOpened', { date: formatDate(book.lastOpened) }) : '',
                            ]
                              .filter(Boolean)
                              .join(' · '),
                          ),
                        ),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'bs-button bs-apple-import',
                            disabled: !book.importable || book.imported || importing !== '',
                            onClick: () => importBook(book),
                          },
                          importing === book.assetID
                            ? t('appleImporting')
                            : book.imported
                              ? t('appleOnShelf')
                              : !book.importable
                                ? book.format === 'audiobook'
                                  ? t('appleUnsupportedShort')
                                  : t('appleSourceUnavailableShort')
                                : t('appleImport'),
                        ),
                      ),
                    ),
          ),
          h(
            'footer',
            { className: 'bs-apple-foot' },
            h('span', { className: 'bs-apple-count' }, t('appleTotal', { count: total })),
            nextOffset !== null
              ? h(
                  'button',
                  { type: 'button', className: 'bs-button', disabled: loading, onClick: () => load(query, nextOffset) },
                  loading ? t('appleLoading') : t('appleLoadMore'),
                )
              : null,
            h('button', { type: 'button', className: 'bs-button', onClick: onClose }, t('dismiss')),
          ),
        ),
      )
    }

    // Shared by the import button and both shelf layouts. Position against
    // the clipping container, which can be much smaller than the host window.
    function useShelfMenu() {
      const [open, setOpen] = useState(false)
      const trigger = useRef(null)
      const menu = useRef(null)
      const fromEnd = useRef(false)
      const close = () => {
        setOpen(false)
        trigger.current?.focus({ preventScroll: true })
      }
      useLayoutEffect(() => {
        if (!open) return
        const node = menu.current
        const button = trigger.current
        const bounds = button.closest('.bs-scroll,.bs-root')
        const position = () => {
          const clip = bounds.getBoundingClientRect()
          const anchor = button.getBoundingClientRect()
          if (anchor.bottom <= clip.top || anchor.top >= clip.bottom) { setOpen(false); return }
          node.style.maxWidth = Math.max(0, bounds.clientWidth - 16) + 'px'
          node.style.maxHeight = Math.max(0, bounds.clientHeight - 16) + 'px'
          node.style.top = '0'
          node.style.left = '0'
          const rect = node.getBoundingClientRect()
          const x = Math.max(clip.left + 8, Math.min(anchor.right - rect.width, clip.left + bounds.clientWidth - rect.width - 8))
          const above = anchor.top - clip.top
          const below = clip.top + bounds.clientHeight - anchor.bottom
          const y = below < rect.height + 14 && above > below ? anchor.top - rect.height - 6 : anchor.bottom + 6
          const top = Math.max(clip.top + 8, Math.min(y, clip.top + bounds.clientHeight - rect.height - 8))
          node.style.left = (x - rect.left) + 'px'
          node.style.top = (top - rect.top) + 'px'
        }
        position()
        const items = node.querySelectorAll('[role=menuitem]')
        items[fromEnd.current ? items.length - 1 : 0]?.focus({ preventScroll: true })
        const outside = event => {
          if (!button.contains(event.target) && !node.contains(event.target)) setOpen(false)
        }
        const keys = event => {
          if (event.defaultPrevented || event.isComposing) return
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            close()
            return
          }
        }
        const observer = new ResizeObserver(position)
        observer.observe(bounds)
        observer.observe(button)
        document.addEventListener('pointerdown', outside)
        document.addEventListener('focusin', outside)
        document.addEventListener('keydown', keys)
        bounds.addEventListener('scroll', position)
        return () => {
          observer.disconnect()
          document.removeEventListener('pointerdown', outside)
          document.removeEventListener('focusin', outside)
          document.removeEventListener('keydown', keys)
          bounds.removeEventListener('scroll', position)
        }
      }, [open])
      const triggerProps = {
        ref: trigger, 'aria-haspopup': 'menu', 'aria-expanded': open,
        onClick: () => { fromEnd.current = false; setOpen(value => !value) },
        onKeyDown: event => {
          if (open || !['ArrowUp', 'ArrowDown'].includes(event.key)) return
          event.preventDefault()
          fromEnd.current = event.key === 'ArrowUp'
          setOpen(true)
        },
      }
      return { open, close, triggerProps, menu }
    }

    function BookActions({ t, book, row, onRename, onEditTags, onGenerateAudio, onAskDelete }) {
      const { open, close, triggerProps, menu } = useShelfMenu()
      const item = (label, icon, action) => h('button', {
        type: 'button', role: 'menuitem', className: label === 'delete' ? 'bs-row-menu-danger' : undefined,
        onClick: () => { close(); action(book) },
      }, icon, t(label))
      return h(React.Fragment, null,
        h('button', {
          type: 'button', className: row ? 'bs-row-more' : 'bs-more',
          title: t('more'), 'aria-label': t('more'), ...triggerProps,
        }, h(MoreIcon)),
        open && h('div', { className: row ? 'bs-row-menu' : 'bs-cover-menu', ref: menu, onKeyDown: menuNavigation, role: 'menu', 'aria-label': t('more') },
          item('rename', svgIcon(16, h('path', { d: 'M4 16 16.7 3.3a2.6 2.6 0 0 1 3.7 3.7L7.7 19.7 3 21zM14.5 5.5l3.7 3.7M12 21h9' })), book => onRename(book, 'title')),
          item('bookTags', h(TagIcon, { size: 16 }), onEditTags),
          item('audiobookMenu', h(SpeechIcon, { size: 16 }), onGenerateAudio),
          h('div', { role: 'separator' }),
          item('delete', h(TrashIcon, { size: 16 }), onAskDelete),
        ),
      )
    }

    function ImportMenu({ t, disabled = false, busy = false, onPickFiles, onLinkFolder }) {
      const { open, close, triggerProps, menu } = useShelfMenu()
      const choose = (action) => {
        close()
        action()
      }

      return h(
        'div',
        { className: 'bs-import-menu-wrap' },
        h(
          'button',
          {
            type: 'button',
            className: 'bs-button bs-button-primary bs-import-trigger',
            ...triggerProps,
            disabled,
            'aria-label': t('import'),
            title: t('import'),
          },
          busy ? h(Spinner, { small: true }) : h(PlusIcon),
          h('span', null, busy ? t('importing') : t('import')),
          h(ChevronDownIcon, { size: 12 }),
        ),
        open
          ? h(
              'div',
              { className: 'bs-import-menu', ref: menu, onKeyDown: menuNavigation, role: 'menu', 'aria-label': t('import') },
              h(
                'button',
                {
                  type: 'button',
                  className: 'bs-import-menu-item',
                  role: 'menuitem',
                  onClick: () => choose(onPickFiles),
                },
                h(BookIcon, { size: 16 }),
                h(
                  'span',
                  { className: 'bs-import-menu-info' },
                  h('strong', null, t('importFilesMenu')),
                  h('span', null, t('importFilesHint')),
                ),
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'bs-import-menu-item',
                  role: 'menuitem',
                  onClick: () => choose(onLinkFolder),
                },
                h(LinkIcon, { size: 16 }),
                h(
                  'span',
                  { className: 'bs-import-menu-info' },
                  h('strong', null, t('importFolderMenu')),
                  h('span', null, t('importFolderHint')),
                ),
              ),
            )
          : null,
      )
    }

    function LinkImportDialog({ t, base, onClose, onChanged }) {
      const [session, setSession] = useState(null)
      const [picking, setPicking] = useState(false)
      const [error, setError] = useState('')
      const [notice, setNotice] = useState(null)
      const [adding, setAdding] = useState('')
      const [added, setAdded] = useState(new Set())
      const [modes, setModes] = useState({})
      const [filter, setFilter] = useState('')

      useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key !== 'Escape' || event.defaultPrevented) return
          event.preventDefault()
          event.stopPropagation()
          onClose()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [onClose])

      const pickFolder = useCallback(async () => {
        setPicking(true)
        setError('')
        setNotice(null)
        try {
          const response = await fetch(resourceUrl(base, `${API_ROOT}/links/pick`), { method: 'POST' })
          const payload = await parseResponse(response)
          if (payload && payload.cancelled) {
            setNotice({ kind: 'ok', text: t('linkPickCancelled') })
            return
          }
          setSession(payload)
          setFilter('')
          setAdded(new Set())
          setModes({})
        } catch (failure) {
          setError(t('linkPickFailed', { message: failure instanceof Error ? failure.message : String(failure) }))
        } finally {
          setPicking(false)
        }
      }, [base, t])

      const addFile = useCallback(
        async (file) => {
          if (session === null || adding !== '') return
          setAdding(file.name)
          setNotice(null)
          try {
            const response = await fetch(resourceUrl(base, `${API_ROOT}/links/import`), {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ token: session.token, name: file.name }),
            })
            const payload = await parseResponse(response)
            setAdded((current) => {
              const next = new Set(current)
              next.add(file.name)
              return next
            })
            const mode = payload && payload.mode === 'copy' ? 'copy' : 'symlink'
            setModes((current) => ({ ...current, [file.name]: mode }))
            const title = payload && payload.book ? payload.book.title : file.name
            setNotice({
              kind: 'ok',
              text: payload && payload.duplicate
                ? t('linkAlready')
                : mode === 'copy'
                  ? t('linkAddedCopy', { title })
                  : t('linkAdded', { title }),
            })
            if (typeof onChanged === 'function') onChanged()
          } catch (failure) {
            setNotice({
              kind: 'error',
              text: t('linkFailed', { message: failure instanceof Error ? failure.message : String(failure) }),
            })
          } finally {
            setAdding('')
          }
        },
        [adding, base, onChanged, session, t],
      )

      const files = session && Array.isArray(session.files) ? session.files : []
      const normalized = filter.trim().toLocaleLowerCase()
      const visible = normalized === '' ? files : files.filter((file) => file.name.toLocaleLowerCase().includes(normalized))
      const folder = session && typeof session.directory === 'string'
        ? session.directory.split('/').filter(Boolean).pop() || session.directory
        : ''

      return h(
        React.Fragment,
        null,
        h('div', { className: 'bs-apple-backdrop', onClick: onClose }),
        h(
          'div',
          {
            className: 'bs-apple-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': t('addLocalBooks'),
            onClick: (event) => event.stopPropagation(),
          },
          h(
            'header',
            { className: 'bs-apple-head' },
            h(
              'div',
              { className: 'bs-apple-heading' },
              h('h2', { className: 'bs-apple-title' }, t('addLocalBooks')),
              h('p', { className: 'bs-apple-hint' }, t('linkImportHint')),
            ),
            h(
              'button',
              { type: 'button', className: 'bs-icon-button', onClick: onClose, title: t('dismiss'), 'aria-label': t('dismiss') },
              h(CloseIcon),
            ),
          ),
          session === null
            ? h(
                'div',
                { className: 'bs-link-choose' },
                h('div', { className: 'bs-link-choose-icon' }, h(LinkIcon, { size: 26 })),
                h('strong', null, t('linkChooseTitle')),
                h('span', null, t('linkPickHint')),
                error !== ''
                  ? h('p', { className: 'bs-link-error', role: 'alert' }, error)
                  : null,
                notice !== null
                  ? h('p', { className: 'bs-link-note' }, notice.text)
                  : null,
                h(
                  'button',
                  { type: 'button', className: 'bs-button bs-button-primary', onClick: pickFolder, disabled: picking },
                  picking ? t('linkPicking') : t('linkPickFolder'),
                ),
              )
            : h(
                React.Fragment,
                null,
                h(
                  'div',
                  { className: 'bs-link-folderbar' },
                  h('div', { className: 'bs-link-folder' },
                    h('strong', { title: session.directory }, folder),
                    h('span', null, t('linkFileCount', { count: files.length })),
                  ),
                  h(
                    'button',
                    { type: 'button', className: 'bs-button', onClick: pickFolder, disabled: picking || adding !== '' },
                    picking ? t('linkPicking') : t('linkChooseAnother'),
                  ),
                ),
                error !== ''
                  ? h('div', { className: 'bs-apple-notice bs-apple-notice-error', role: 'alert' }, error)
                  : null,
                h(
                  'div',
                  { className: 'bs-apple-search' },
                  h(SearchIcon),
                  h('input', {
                    type: 'text',
                    className: 'bs-search-input',
                    value: filter,
                    placeholder: t('linkFilterPlaceholder'),
                    'aria-label': t('linkFilterPlaceholder'),
                    spellCheck: false,
                    onChange: (event) => setFilter(event.target.value),
                  }),
                ),
                notice !== null
                  ? h(
                      'div',
                      { className: `bs-apple-notice bs-apple-notice-${notice.kind}`, role: 'status', 'aria-live': 'polite' },
                      notice.text,
                    )
                  : null,
                h(
                  'div',
                  { className: 'bs-apple-list', role: 'list' },
                  visible.length === 0
                    ? h(
                        'div',
                        { className: 'bs-apple-state' },
                        h(BookIcon, { size: 24 }),
                        h('strong', null, t('linkNoFiles')),
                        h('span', null, t('linkNoFilesHint')),
                      )
                    : visible.map((file) =>
                        h(
                          'div',
                          { className: 'bs-apple-row', key: file.name, role: 'listitem' },
                          h('span', { className: 'bs-apple-format' }, String(file.format || '').toUpperCase()),
                          h(
                            'div',
                            { className: 'bs-apple-info' },
                            h('div', { className: 'bs-apple-book-title', title: file.name }, file.name.replace(/\.[^.]+$/, '')),
                            h(
                              'div',
                              { className: 'bs-apple-meta' },
                              `${formatBytes(file.bytes)} · ${t((modes[file.name] || file.mode) === 'copy' ? 'linkCopyShort' : 'linkSoftShort')}`,
                            ),
                          ),
                          h(
                            'button',
                            {
                              type: 'button',
                              className: 'bs-button bs-apple-import',
                              disabled: file.linked || added.has(file.name) || adding !== '',
                              onClick: () => addFile(file),
                            },
                            adding === file.name
                              ? t('linkAdding')
                              : file.linked || added.has(file.name)
                                ? t('linkAlready')
                                : t('linkAdd'),
                          ),
                        ),
                      ),
                ),
                h(
                  'footer',
                  { className: 'bs-apple-foot' },
                  h('span', { className: 'bs-apple-count' }, t('linkSoftNote')),
                  h('button', { type: 'button', className: 'bs-button', onClick: onClose }, t('linkDone')),
                ),
              ),
        ),
      )
    }

    function BookRenameDialog({ t, book, field, saving, error, onClose, onSave }) {
      const [title, setTitle] = useState(book.title || '')
      const [author, setAuthor] = useState(book.author || '')

      useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key !== 'Escape' || event.defaultPrevented) return
          event.preventDefault()
          event.stopPropagation()
          onClose()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [onClose])

      const submit = (event) => {
        event.preventDefault()
        if (saving) return
        onSave({ title: title.trim(), author: author.trim() })
      }

      return h(
        React.Fragment,
        null,
        h('div', { className: 'bs-apple-backdrop', onClick: onClose }),
        h(
          'div',
          {
            className: 'bs-apple-dialog bs-rename-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': t('rename'),
            onClick: (event) => event.stopPropagation(),
          },
          h(
            'header',
            { className: 'bs-apple-head' },
            h(
              'div',
              { className: 'bs-apple-heading' },
              h('h2', { className: 'bs-apple-title' }, t('rename')),
            ),
            h(
              'button',
              { type: 'button', className: 'bs-icon-button', onClick: onClose, title: t('dismiss'), 'aria-label': t('dismiss') },
              h(CloseIcon),
            ),
          ),
          h(
            'form',
            { className: 'bs-rename-form', onSubmit: submit },
            h(
              'div',
              { className: 'bs-rename-body' },
              h(
                'label',
                { className: 'bs-rename-field' },
                h('span', { className: 'bs-rename-label' }, t('bookTitleLabel')),
                h('input', {
                  type: 'text',
                  className: 'bs-rename-input',
                  value: title,
                  maxLength: 500,
                  autoFocus: field === 'title',
                  onChange: (event) => setTitle(event.target.value),
                }),
              ),
              h(
                'label',
                { className: 'bs-rename-field' },
                h('span', { className: 'bs-rename-label' }, t('bookAuthorLabel')),
                h('input', {
                  type: 'text',
                  className: 'bs-rename-input',
                  value: author,
                  maxLength: 500,
                  autoFocus: field === 'author',
                  onChange: (event) => setAuthor(event.target.value),
                }),
              ),
              error !== ''
                ? h('p', { className: 'bs-rename-error', role: 'alert' }, error)
                : null,
            ),
            h(
              'div',
              { className: 'bs-apple-foot bs-rename-foot' },
              h(
                'button',
                { type: 'button', className: 'bs-button', onClick: onClose, disabled: saving },
                t('cancel'),
              ),
              h(
                'button',
                { type: 'submit', className: 'bs-button bs-button-primary', disabled: saving || title.trim() === '' },
                saving ? t('saving') : t('save'),
              ),
            ),
          ),
        ),
      )
    }

    // Whole-book audio is rendered from text extracted here, because the Host
    // has no DOM parser: EPUB uses the same parser as the reader, PDF reuses
    // the reader's PDF.js. Only the resulting plain text crosses the wire.
    async function extractBookText(base, book) {
      const response = await fetch(resourceUrl(base, `${API_ROOT}/books/${book.id}/file`))
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const bytes = new Uint8Array(await response.arrayBuffer())
      if (book.format === 'epub') {
        const [module, speech] = await Promise.all([loadEpubModule(base), loadTtsSentences(base)])
        const data = module.parseEpub(bytes)
        const parts = []
        for (const chapter of data.chapters || []) {
          const text = speech.htmlToSpeakText((chapter && chapter.html) || '')
          if (text !== '') parts.push(text)
        }
        return parts.join('\n\n')
      }
      if (book.format === 'pdf') {
        const [pdfjs, textIndex] = await Promise.all([loadPdfjs(base), loadClientLib(base, 'text-index')])
        const handle = await createPdfWorker(pdfjs, base)
        let loading
        try {
          loading = pdfjs.getDocument({
            data: bytes,
            cMapUrl: absoluteServiceUrl(base, `${ASSET_ROOT}/cmaps/`),
            cMapPacked: true,
            standardFontDataUrl: absoluteServiceUrl(base, `${ASSET_ROOT}/standard_fonts/`),
            wasmUrl: absoluteServiceUrl(base, `${ASSET_ROOT}/wasm/`),
            isEvalSupported: false,
          })
          const document = await loading.promise
          const parts = []
          for (let number = 1; number <= document.numPages; number += 1) {
            const page = await document.getPage(number)
            const content = await page.getTextContent()
            parts.push(textIndex.joinPdfItems(content.items))
          }
          return parts.join('\n\n')
        } finally {
          if (loading) await loading.destroy().catch(() => undefined)
          releasePdfWorker(pdfjs, handle)
        }
      }
      return ''
    }

    function formatDuration(seconds) {
      const total = Math.max(0, Math.round(Number(seconds) || 0))
      const hours = Math.floor(total / 3600)
      const minutes = Math.floor((total % 3600) / 60)
      const rest = total % 60
      if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`
      return `${minutes}:${String(rest).padStart(2, '0')}`
    }

    function formatMoney(value) {
      const number = Number(value) || 0
      return number >= 0.01 ? number.toFixed(2) : number.toFixed(4)
    }

    // The dialog shows the whole-book estimate before
    // anything is synthesised; the render then runs in the Host, so closing the
    // dialog does not stop it.
    function AudiobookDialog({ t, base, book, onClose, onOpenSettings }) {
      const [phase, setPhase] = useState('extracting')
      const [plan, setPlan] = useState(null)
      const [providers, setProviders] = useState([])
      const [provider, setProvider] = useState('')
      const [voice, setVoice] = useState('')
      const preferences = useRef({})
      const language = useRef('')

      function savedVoice(item) {
        const settings = preferences.current
        const voices = item.voices || []
        if (item.supports?.autoVoice && (settings.autoVoice || settings.provider !== item.id)) return ''
        const id = resolveSpeechVoice({ provider: item.id, voices, settings, language: language.current })
        return voices.some(v => v.id === id) ? id : voices[0]?.id || ''
      }

      function renderVoice(item, id) {
        if (id || !item.supports?.autoVoice) return id
        const voices = item.voices || []
        return pickVoiceForLanguage(voices, language.current) || voices[0]?.id || ''
      }

      const [speed, setSpeed] = useState(1)
      const [job, setJob] = useState(null)
      const [error, setError] = useState('')
      const [updatingEstimate, setUpdatingEstimate] = useState(false)
      const [estimateReady, setEstimateReady] = useState(false)
      const [starting, setStarting] = useState(false)
      const aliveRef = useRef(true)
      const actionRef = useRef(false)

      useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key !== 'Escape' || event.defaultPrevented) return
          event.preventDefault()
          event.stopPropagation()
          onClose()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [onClose])

      useEffect(() => () => { aliveRef.current = false }, [])

      useEffect(() => {
        let cancelled = false
        ;(async () => {
          try {
            const capabilities = await requestJson(base, '/tts/capabilities')
            const available = (capabilities.providers || []).filter(item =>
              item.available !== false && item.id !== 'local' && (item.id !== 'moss' || item.configured))
            if (cancelled) return
            const settings = capabilities.settings || {}
            const selected = available.find(item => item.id === settings.provider)
              || available.find(item => item.id === capabilities.defaultProvider)
            if (!selected) throw new Error(t('audiobookNoKey'))
            const text = await extractBookText(base, book)
            if (cancelled) return
            if (text.trim() === '') throw new Error(t('audiobookNoText'))
            preferences.current = settings
            language.current = detectSpeechLanguage(text.slice(0, 8000))
            const initialVoice = savedVoice(selected)
            const initialSpeed = settings.speed || 1
            setProviders(available)
            setProvider(selected.id)
            setVoice(initialVoice)
            setSpeed(initialSpeed)
            const payload = await requestJson(base, `/books/${book.id}/audio/plan`, {
              method: 'POST',
              body: JSON.stringify({ text, voice: renderVoice(selected, initialVoice), speed: initialSpeed, provider: selected.id }),
            })
            if (cancelled) return
            setPlan(payload.plan)
            setEstimateReady(true)
            const current = await requestJson(base, `/books/${book.id}/audio`)
            if (cancelled) return
            setJob(current.state)
            setPhase(current.state.status === 'done' ? 'done' : ['running', 'cancelling'].includes(current.state.status) ? 'running' : 'ready')
          } catch (failure) {
            if (cancelled) return
            setError(failure instanceof Error ? failure.message : String(failure))
            setPhase('error')
          }
        })()
        return () => { cancelled = true }
      }, [base, book, t])

      useEffect(() => {
        if (phase !== 'running') return undefined
        let cancelled = false
        const poll = async () => {
          try {
            const payload = await requestJson(base, `/books/${book.id}/audio`)
            if (cancelled) return
            setJob(payload.state)
            if (payload.state.status === 'done') setPhase('done')
            else if (payload.state.status === 'failed') {
              setError(payload.state.error || t('audiobookFailed'))
              setPhase('error')
            } else if (payload.state.status === 'cancelled') setPhase('ready')
          } catch {
            // A transient poll failure must not discard a running render.
          }
        }
        const timer = setInterval(() => { void poll() }, 1000)
        void poll()
        return () => { cancelled = true; clearInterval(timer) }
      }, [phase, base, book.id, t])

      const replan = async (nextProvider, nextVoice, nextSpeed) => {
        if (actionRef.current) return
        actionRef.current = true
        setUpdatingEstimate(true)
        setEstimateReady(false)
        setProvider(nextProvider)
        setVoice(nextVoice)
        setSpeed(nextSpeed)
        setError('')
        try {
          const payload = await requestJson(base, `/books/${book.id}/audio/plan`, {
            method: 'POST',
            body: JSON.stringify({ provider: nextProvider, voice: renderVoice(providers.find(item => item.id === nextProvider), nextVoice), speed: nextSpeed }),
          })
          if (aliveRef.current) {
            setPlan(payload.plan)
            setEstimateReady(true)
          }
        } catch (failure) {
          if (aliveRef.current) setError(failure instanceof Error ? failure.message : String(failure))
        } finally {
          actionRef.current = false
          if (aliveRef.current) setUpdatingEstimate(false)
        }
      }

      const start = async () => {
        if (actionRef.current || !estimateReady || !plan?.id) return
        actionRef.current = true
        setStarting(true)
        setError('')
        try {
          const payload = await requestJson(base, `/books/${book.id}/audio/start`, {
            method: 'POST',
            body: JSON.stringify({ planId: plan.id }),
          })
          if (!aliveRef.current) return
          setJob(payload.state)
          if (payload.state.status === 'failed') {
            setError(payload.state.error || t('audiobookFailed'))
            setPhase('error')
          } else {
            setPhase(payload.state.status === 'done' ? 'done' : payload.state.status === 'cancelled' ? 'ready' : 'running')
          }
        } catch (failure) {
          if (!aliveRef.current) return
          setError(failure instanceof Error ? failure.message : String(failure))
          setEstimateReady(false)
          setPhase('error')
        } finally {
          actionRef.current = false
          if (aliveRef.current) setStarting(false)
        }
      }

      const cancel = async () => {
        try {
          const payload = await requestJson(base, `/books/${book.id}/audio/cancel`, { method: 'POST', body: '{}' })
          if (!aliveRef.current) return
          setJob(payload.state)
        } catch (failure) {
          if (aliveRef.current) setError(failure instanceof Error ? failure.message : String(failure))
        }
      }

      const currentProvider = providers.find(item => item.id === provider)
      const voiceOptions = currentProvider?.voices || []
      const needsSetup = currentProvider?.configured === false
      const changeProvider = (id) => {
        const item = providers.find(item => item.id === id)
        if (item) void replan(id, savedVoice(item), speed)
      }
      const estimate = plan
      const percent = job && job.total > 0 ? Math.min(100, Math.round((job.done / job.total) * 100)) : 0
      const downloadUrl = resourceUrl(base, `${API_ROOT}/books/${book.id}/audio/file`)
      const busy = phase === 'extracting' || phase === 'running' || updatingEstimate || starting
      const needsEstimate = estimate !== null && (!estimateReady || (phase === 'done' && job?.plan?.id === estimate.id))
      const downloadExt = (job && job.audio && job.audio.ext) || (estimate && estimate.format === 'mp3' ? '.mp3' : '.wav')
      // Only DeepSeek has a published per-character price; other services keep
      // the estimate free of cost and billed-character rows.
      const costItems = estimate && estimate.priced
        ? [
            h('div', { className: 'bs-audiobook-item', key: 'billed' }, h('span', { className: 'bs-audiobook-label' }, t('audiobookBilled')), h('span', { className: 'bs-audiobook-value' }, estimate.billedCharacters.toLocaleString())),
            h(
              'div',
              { className: 'bs-audiobook-item', key: 'cost' },
              h('span', { className: 'bs-audiobook-label' }, t('audiobookCost')),
              h('span', { className: 'bs-audiobook-value' }, `¥${formatMoney(estimate.cost)}`),
              estimate.promo
                ? h('span', { className: 'bs-audiobook-label' }, t('audiobookPromo', { price: formatMoney(estimate.listCost) }))
                : null,
            ),
          ]
        : []

      return h(
        React.Fragment,
        null,
        h('div', { className: 'bs-apple-backdrop', onClick: onClose }),
        h(
          'div',
          {
            className: 'bs-apple-dialog bs-settings-dialog bs-audiobook-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': t('audiobookTitle'),
            onClick: (event) => event.stopPropagation(),
          },
          h(
            'header',
            { className: 'bs-apple-head' },
            h(
              'div',
              { className: 'bs-apple-heading' },
              h('h2', { className: 'bs-apple-title' }, t('audiobookTitle')),
              h('p', { className: 'bs-apple-sub' }, book.title || t('untitled')),
            ),
            h('button', { type: 'button', className: 'bs-icon-button', onClick: onClose, title: t('dismiss'), 'aria-label': t('dismiss') }, h(CloseIcon)),
          ),
          h(
            'div',
            { className: 'bs-settings-body bs-pref-speech bs-audiobook-body' },
            phase === 'extracting'
              ? h('p', { className: 'bs-audiobook-hint' }, h(Spinner, { small: true }), ' ', t('audiobookParsing'))
              : null,
            updatingEstimate
              ? h('p', { className: 'bs-audiobook-hint', role: 'status' }, t('audiobookEstimating'))
              : null,
            error !== ''
              ? h('p', { className: 'bs-rename-error', role: 'alert' }, error)
              : null,
            estimate !== null
              ? h(
                  React.Fragment,
                  null,
                  h(
                    'div',
                    { className: 'bs-pref-group bs-audiobook-fields' },
                    h('label', { className: 'bs-tts-field' },
                      h('span', null, t('ttsProvider')),
                      h('select', {
                        className: 'bs-tts-select', 'aria-label': t('ttsProvider'),
                        value: provider, disabled: busy,
                        onChange: event => changeProvider(event.target.value),
                      }, speechProviderOptions(providers, t))),
                    currentProvider?.supports?.autoVoice
                      ? h(VoiceSelect, {
                          key: provider, t, provider, voices: voiceOptions, value: voice, disabled: busy,
                          onChange: value => { void replan(provider, value, speed) },
                        })
                      : h('label', { className: 'bs-tts-field' },
                          h('span', null, t('ttsVoice')),
                          h('select', {
                            className: 'bs-tts-select', 'aria-label': t('ttsVoice'),
                            value: voice, disabled: busy || !voiceOptions.length,
                            onChange: event => { void replan(provider, event.target.value, speed) },
                          }, voiceOptions.length
                            ? voiceOptions.map(item => h('option', { key: item.id, value: item.id },
                                provider === 'moss' ? t('moss' + item.id) : item.label || item.name || item.id))
                            : h('option', { value: '' }, t('audiobookDefaultVoice')))),
                    h('label', { className: 'bs-tts-field' },
                      h('span', null, t('ttsSpeed')),
                      h('select', {
                        className: 'bs-tts-select', 'aria-label': t('ttsSpeed'),
                        value: String(speed), disabled: busy,
                        onChange: event => { void replan(provider, voice, Number(event.target.value)) },
                      }, speechSpeedOptions(speed))),
                  ),
                  needsSetup && h('p', { className: 'bs-audiobook-hint' }, t('audiobookNoKey')),
                  estimateReady && !updatingEstimate ? h(
                    'div',
                    { className: 'bs-pref-group bs-audiobook-grid' },
                    h('div', { className: 'bs-audiobook-item' }, h('span', { className: 'bs-audiobook-label' }, t('audiobookCharacters')), h('span', { className: 'bs-audiobook-value' }, estimate.characters.toLocaleString())),
                    h('div', { className: 'bs-audiobook-item' }, h('span', { className: 'bs-audiobook-label' }, t('audiobookSentences')), h('span', { className: 'bs-audiobook-value' }, estimate.sentences.toLocaleString())),
                    h('div', { className: 'bs-audiobook-item' }, h('span', { className: 'bs-audiobook-label' }, t('audiobookDuration')), h('span', { className: 'bs-audiobook-value' }, `≈ ${formatDuration(estimate.durationSeconds)}`)),
                    h('div', { className: 'bs-audiobook-item' }, h('span', { className: 'bs-audiobook-label' }, t('audiobookSize')), h('span', { className: 'bs-audiobook-value' }, formatBytes(estimate.bytes))),
                    ...costItems,
                  ) : null,
                  !needsSetup && !estimate.priced && ['edge', 'openai'].includes(provider)
                    ? h('p', { className: 'bs-audiobook-hint' }, t('audiobookUnpricedHint')) : null,
                )
              : null,
            job !== null && (phase === 'running' || phase === 'done')
              ? h(
                  'div',
                  { className: 'bs-audiobook-progress' },
                  h('div', {
                    className: 'bs-audiobook-progress-fill',
                    style: { width: `${phase === 'done' ? 100 : percent}%` },
                  }),
                )
              : null,
            job !== null && phase === 'running'
              ? h('p', { className: 'bs-audiobook-hint' }, t('audiobookProgress', { done: job.done, total: job.total, size: formatBytes(job.bytes || 0) }))
              : null,
            phase === 'done' && job && job.audio
              ? h(
                  'div',
                  { className: 'bs-audiobook-done' },
                  h('p', { className: 'bs-audiobook-hint' }, t('audiobookDone', { size: formatBytes(job.audio.bytes), seconds: job.audio.seconds ? formatDuration(job.audio.seconds) : formatDuration(estimate ? estimate.durationSeconds : 0) })),
                  h('a', { className: 'bs-button bs-button-primary', href: downloadUrl, download: `${book.title || book.id}${downloadExt}` }, t('audiobookDownload')),
                )
              : null,
            phase === 'running'
              ? h('p', { className: 'bs-audiobook-hint' }, t('audiobookBackground'))
              : null,
          ),
          h(
            'div',
            { className: 'bs-apple-foot' },
            h('button', { type: 'button', className: 'bs-audiobook-link', onClick: onOpenSettings },
              t('audiobookSettingsLink'), h(ChevronRightIcon, { size: 14 })),
            h('button', { type: 'button', className: 'bs-button', onClick: onClose }, phase === 'done' ? t('dismiss') : t('cancel')),
            phase === 'running'
              ? h('button', { type: 'button', className: 'bs-button', disabled: job?.status === 'cancelling', onClick: () => { void cancel() } }, t('audiobookCancel'))
              : h(
                  'button',
                  {
                    type: 'button',
                    className: 'bs-button bs-button-primary',
                    onClick: needsEstimate ? () => { void replan(provider, voice, speed) } : () => { void start() },
                    disabled: estimate === null || busy || needsSetup,
                  },
                  needsEstimate ? t('audiobookReestimate') : phase === 'done' ? t('audiobookRegenerate') : t('audiobookStart'),
                ),
          ),
        ),
      )
    }

    function missingCoverId(book) {
      return book.format === 'epub' && !book.cover && (Number(book.bytes) || 0) < 48 * 1024 * 1024 ? book.id : undefined
    }

    function BookCard({ book, base = '', t, onOpen, onDelete, confirming, deleting, onAskDelete, onCancelDelete, onRename, onEditTags, onGenerateAudio }) {
      // The Host sends the effective status (manual override or progress). The
      // card label must follow it, or a manual "finished" would still print the
      // percent-derived "continue reading".
      const percent = bookPercent(book)
      const status = bookStatus(book)
      const subtitle = shelfSubtitle(book, t)
      const title = shelfTitle(book, t)
      const coverSrc = bookCoverUrl(book, base)
      const [loadedCover, setLoadedCover] = useState('')
      const [failedCover, setFailedCover] = useState('')
      const coverFailed = coverSrc !== '' && failedCover === coverSrc
      const coverLoaded = coverSrc !== '' && loadedCover === coverSrc

      const cover = h(
        'span',
        { className: 'bs-cover-frame' },
        h('span', { className: 'bs-cover-title' }, title),
        h('span', { className: 'bs-cover-author' }, book.author?.trim() || t('unnamedAuthor')),
        coverSrc !== '' && !coverFailed
          ? h('img', {
              className: 'bs-cover-img',
              src: coverSrc,
              alt: '',
              loading: 'lazy',
              decoding: 'async',
              'data-loaded': coverLoaded ? 'true' : undefined,
              onLoad: () => setLoadedCover(coverSrc),
              onError: () => setFailedCover(coverSrc),
            })
          : null,
      )
      const interactive = confirming
        ? h(
            'div',
            { className: 'bs-cover', style: coverStyle(book), role: 'group', 'aria-label': t('deleteTitle') },
            cover,
            h(
              'div',
              { className: 'bs-confirm' },
              h('p', { className: 'bs-confirm-title' }, t('deleteBody', { title })),
              h(
                'div',
                { className: 'bs-confirm-actions' },
                h(
                  'button',
                  { type: 'button', className: 'bs-confirm-button danger', disabled: deleting, onClick: () => onDelete(book) },
                  deleting ? t('deleting') : t('confirmDelete'),
                ),
                h(
                  'button',
                  { type: 'button', className: 'bs-confirm-button', disabled: deleting, onClick: onCancelDelete },
                  t('cancel'),
                ),
              ),
            ),
          )
        : h(
            'button',
            {
              type: 'button',
              className: 'bs-cover',
              style: coverStyle(book),
              onClick: () => onOpen(book),
              'aria-label': t('openBook', { title }),
            },
            cover,
          )

      return h(
        'article',
        { className: 'bs-card', 'data-cover-book': missingCoverId(book) },
        h(
          'div',
          { className: 'bs-cover-wrap' },
          interactive,
          confirming
            ? null
            : h(
                'button',
                {
                  type: 'button',
                  className: 'bs-delete',
                  onClick: () => onAskDelete(book),
                  title: t('delete'),
                  'aria-label': t('deleteBook', { title }),
                },
                h(TrashIcon),
              ),
          !confirming && h(BookActions, { t, book, onRename, onEditTags, onGenerateAudio, onAskDelete }),
        ),
        h(
          'div',
          { className: 'bs-meta' },
          h('div', { className: 'bs-book-title', title }, title),
          h(
            'div',
            { className: 'bs-book-sub', title: subtitle },
            subtitle,
          ),
          status === 'reading'
            ? h(
                'div',
                {
                  className: 'bs-card-progress',
                  role: 'progressbar',
                  'aria-label': t('readingProgress'),
                  'aria-valuemin': 0,
                  'aria-valuemax': 100,
                  'aria-valuenow': Math.round(percent * 100),
                },
                h('div', { className: 'bs-card-progress-fill', style: { width: `${percent * 100}%` } }),
              )
            : null,
        ),
      )
    }

    function BookRow({ book, base = '', t, onOpen, onDelete, confirming, deleting, onAskDelete, onCancelDelete, onRename, onEditTags, onGenerateAudio }) {
      const percent = bookPercent(book)
      const status = bookStatus(book)
      const subtitle = shelfSubtitle(book, t)
      const title = shelfTitle(book, t)
      const coverSrc = bookCoverUrl(book, base)
      const [coverFailed, setCoverFailed] = useState(false)
      const thumb = h(
        'span',
        { className: 'bs-row-thumb', style: coverStyle(book) },
        coverSrc !== '' && !coverFailed
          ? h('img', {
              className: 'bs-row-cover',
              src: coverSrc,
              alt: '',
              loading: 'lazy',
              decoding: 'async',
              onError: () => setCoverFailed(true),
            })
          : null,
      )

      if (confirming) {
        return h(
          'article',
          { className: 'bs-row bs-row-confirming', role: 'listitem', 'aria-label': t('deleteTitle') },
          thumb,
          h(
            'div',
            { className: 'bs-row-text' },
            h('span', { className: 'bs-row-title' }, t('deleteTitle')),
            h('span', { className: 'bs-row-sub', title: t('deleteBody', { title }) }, t('deleteBody', { title })),
          ),
          h(
            'div',
            { className: 'bs-row-confirm-actions' },
            h(
              'button',
              { type: 'button', className: 'bs-row-confirm-button danger', disabled: deleting, onClick: () => onDelete(book) },
              deleting ? t('deleting') : t('confirmDelete'),
            ),
            h('button', { type: 'button', className: 'bs-row-confirm-button', disabled: deleting, onClick: onCancelDelete }, t('cancel')),
          ),
        )
      }

      return h(
        'article',
        { className: 'bs-row', 'data-cover-book': missingCoverId(book), role: 'listitem', 'data-finished': status === 'finished' ? 'true' : undefined },
        h(
          'button',
          {
            type: 'button',
            className: 'bs-row-open',
            onClick: () => onOpen(book),
            'aria-label': t('openBook', { title }),
          },
          thumb,
          h(
            'span',
            { className: 'bs-row-text' },
            h('span', { className: 'bs-row-title', title }, title),
            h(
              'span',
              { className: 'bs-row-sub', title: subtitle },
              subtitle,
            ),
            status === 'reading'
              ? h(
                  'span',
                  {
                    className: 'bs-row-progress',
                    role: 'progressbar',
                    'aria-label': t('readingProgress'),
                    'aria-valuemin': 0,
                    'aria-valuemax': 100,
                    'aria-valuenow': Math.round(percent * 100),
                  },
                  h('span', { className: 'bs-row-progress-fill', style: { width: `${percent * 100}%` } }),
                )
              : null,
          ),
        ),
        h(
          'div',
          { className: 'bs-row-actions' },
          h(BookActions, { t, book, row: true, onRename, onEditTags, onGenerateAudio, onAskDelete }),
        ),
      )
    }

    function sortBookList(list, mode) {
      const titleOf = (book) => book.title?.trim() || book.name?.trim() || ''
      const authorOf = (book) => String(book && book.author ? book.author : '').trim()
      const compareTitle = (left, right) => titleOf(left).localeCompare(titleOf(right), undefined, { numeric: true, sensitivity: 'base' })
      return list.slice().sort((left, right) => {
        if (mode === 'read') {
          const leftRead = Number(left.progress && left.progress.updatedAt) || 0
          const rightRead = Number(right.progress && right.progress.updatedAt) || 0
          if (leftRead !== rightRead) return rightRead - leftRead
          return (Number(right.addedAt) || 0) - (Number(left.addedAt) || 0)
        }
        if (mode === 'title') return compareTitle(left, right)
        if (mode === 'author') {
          const leftAuthor = authorOf(left)
          const rightAuthor = authorOf(right)
          if (leftAuthor === '' && rightAuthor !== '') return 1
          if (rightAuthor === '' && leftAuthor !== '') return -1
          const order = leftAuthor.localeCompare(rightAuthor, undefined, { sensitivity: 'base' })
          return order !== 0 ? order : compareTitle(left, right)
        }
        return (Number(right.addedAt) || 0) - (Number(left.addedAt) || 0)
      })
    }

    // ----- [shelf:tags] -----
    // Tag manager and per-book tag assignment.
    // Match TAG_LIMITS in tags.js, including code points for emoji names.
    const TAG_LIMITS = { maxTags: 100, maxPerBook: 30, maxNameLength: 32 }
    function tagMatches(name, query) {
      const fold = text => text.normalize('NFKC').toLocaleLowerCase()
      return fold(name).includes(fold(query.trim()))
    }

    function tagErrorText(t, failure) {
      const message = failure instanceof Error ? failure.message : String(failure)
      if (message.includes('already exists')) return t('tagExists')
      if (message.includes('reserved by a built-in')) return t('tagReserved')
      if (message.includes('a tag name must')) return t('tagInvalid')
      return message
    }

    function TagSearch({ t, value, onChange, autoFocus = false, onEnter, readOnly = false }) {
      return h('label', { className: 'bs-search bs-tag-search' }, h(SearchIcon),
        h('input', { type: 'search', className: 'bs-search-input', value, autoFocus, readOnly,
          placeholder: t('searchTags'), 'aria-label': t('searchTags'),
          onChange: event => onChange(event.target.value),
          onKeyDown: event => {
            if (event.nativeEvent.isComposing || readOnly) return
            if (event.key === 'Escape' && value) {
              event.preventDefault()
              event.stopPropagation()
              onChange('')
            } else if (event.key === 'Enter') {
              event.preventDefault()
              onEnter?.()
            }
          },
        }))
    }

    function ShelfCategories({ t, tabs, active, onSelect }) {
      const tags = tabs.filter(tab => tab.key.startsWith('tag:'))
      const bar = useRef(null)
      const [narrow, setNarrow] = useState(false)
      useLayoutEffect(() => {
        const node = bar.current
        const measure = () => setNarrow(node.clientWidth < 760)
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(node)
        return () => observer.disconnect()
      }, [])
      const compact = tags.length > 3 || (narrow && tags.length > 0)
      const row = compact ? tabs.slice(0, tabs.length - tags.length) : tabs
      const label = tab => h(React.Fragment, null,
        h('span', { className: 'bs-tab-label' }, tab.label),
        h('span', { className: 'bs-tab-count' }, String(tab.count)))
      return h('div', { ref: bar, className: 'bs-tabs', role: 'group', 'aria-label': t('categories') },
        h('div', { className: 'bs-status-strip' },
          row.map(tab => h('button', {
            key: tab.key, type: 'button', className: 'bs-tab', title: tab.label,
            'aria-pressed': active === tab.key, onClick: () => onSelect(tab.key),
          }, label(tab)))),
        compact && h(TagFilter, { t, tags, active, onSelect }))
    }

    function TagFilter({ t, tags, active, onSelect }) {
      const { open, close, triggerProps, menu } = useShelfMenu()
      const [query, setQuery] = useState('')
      const selected = tags.find(tag => tag.key === active)
      const results = tags.filter(tag => tagMatches(tag.label, query))
      const choose = tag => {
        onSelect(tag.key === active ? 'all' : tag.key)
        close()
      }
      useEffect(() => { if (!open) setQuery('') }, [open])
      return h(React.Fragment, null,
        h('button', { type: 'button', className: 'bs-tab bs-tag-filter', ...triggerProps,
          'aria-haspopup': 'dialog', 'aria-pressed': Boolean(selected), title: selected?.label || t('filterByTag') },
          h(TagIcon), h('span', { className: 'bs-tab-label' }, selected?.label || t('filterByTag')),
          h('span', { className: 'bs-tab-count' }, String(selected?.count ?? tags.length)), h(ChevronDownIcon)),
        open && h('div', { ref: menu, className: 'bs-tag-filter-panel', role: 'dialog', 'aria-label': t('filterByTag'),
          onKeyDown: event => {
            if (event.nativeEvent.isComposing || !['ArrowDown', 'ArrowUp'].includes(event.key)) return
            const items = Array.from(menu.current.querySelectorAll('input,button'))
            const index = items.indexOf(event.target)
            event.preventDefault()
            items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
          } },
          h(TagSearch, { t, value: query, onChange: setQuery, autoFocus: true,
            onEnter: () => { if (results.length) choose(results[0]) } }),
          h('div', { className: 'bs-tag-filter-list' },
            results.length ? results.map(tag => h('button', {
              key: tag.key, type: 'button', 'aria-pressed': active === tag.key, onClick: () => choose(tag),
            }, h('span', { className: 'bs-tag-name' }, tag.label),
            h('span', { className: 'bs-tab-count' }, String(tag.count))))
              : h('p', { className: 'bs-tag-empty' }, t('noTagMatches')))))
    }

    function TagDialog({ t, title, subtitle, tagCount, onClose, busy, onEscape, children }) {
      const dialog = useRef(null)
      useLayoutEffect(() => {
        const previous = document.activeElement
        dialog.current?.focus({ preventScroll: true })
        return () => previous?.focus?.({ preventScroll: true })
      }, [])
      useEffect(() => {
        const escape = event => {
          if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return
          event.preventDefault()
          event.stopPropagation()
          if (!busy) (onEscape || onClose)()
        }
        window.addEventListener('keydown', escape)
        return () => window.removeEventListener('keydown', escape)
      }, [busy, onClose, onEscape])
      return h(React.Fragment, null,
        h('div', { className: 'bs-apple-backdrop', onClick: busy ? undefined : onClose }),
        h('div', { ref: dialog, tabIndex: -1, className: 'bs-apple-dialog bs-tag-dialog bs-tag-window',
          'data-many': tagCount >= 8,
          role: 'dialog', 'aria-modal': true, 'aria-label': title, onKeyDown: containTab },
          h('header', { className: 'bs-apple-head' },
            h('div', { className: 'bs-apple-heading' },
              h('h2', { className: 'bs-apple-title' }, title),
              h('span', { className: 'bs-apple-sub', title: subtitle }, subtitle)),
            h('button', { type: 'button', className: 'bs-icon-button', disabled: busy,
              onClick: onClose, title: t('dismiss'), 'aria-label': t('dismiss') }, h(CloseIcon, { size: 16 }))),
          children))
    }

    function NewTag({ t, busy, full, onCreate }) {
      const [name, setName] = useState('')
      const input = useRef(null)
      const create = async () => {
        if (busy || !name.trim()) return
        if (await onCreate(name.trim())) setName('')
        input.current?.focus({ preventScroll: true })
      }
      if (full) return h('p', { className: 'bs-tag-empty' }, t('tagLibraryFull', { max: TAG_LIMITS.maxTags }))
      return h('div', { className: 'bs-tag-new' },
        h('input', { ref: input, type: 'text', className: 'bs-rename-input', value: name, readOnly: busy,
          placeholder: t('newTagPlaceholder'), 'aria-label': t('newTagPlaceholder'),
          onChange: event => setName(Array.from(event.target.value).slice(0, TAG_LIMITS.maxNameLength).join('')),
          onKeyDown: event => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            event.preventDefault()
            void create()
          } }),
        h('button', { type: 'button', className: 'bs-button', disabled: busy || !name.trim(), onClick: create },
          h(PlusIcon, { size: 14 }), t('createTag')))
    }

    function BookTagsDialog({ t, book, tags, saving, error, onClose, onSave, onCreateTag }) {
      const [status, setStatus] = useState(book.statusManual ? book.status : 'auto')
      const [selected, setSelected] = useState(() => new Set(Array.isArray(book.tags) ? book.tags : []))
      const [query, setQuery] = useState('')
      const [onlySelected, setOnlySelected] = useState(false)
      const [creating, setCreating] = useState(false)
      const [createError, setCreateError] = useState('')
      const busy = saving || creating
      const full = selected.size >= TAG_LIMITS.maxPerBook
      const toggle = id => {
        setSelected(current => {
          const next = new Set(current)
          if (next.has(id)) next.delete(id)
          else if (next.size < TAG_LIMITS.maxPerBook) next.add(id)
          return next
        })
      }
      useEffect(() => { if (!selected.size) setOnlySelected(false) }, [selected.size])
      const create = async name => {
        if (full || busy) return false
        setCreating(true)
        setCreateError('')
        try {
          const tag = await onCreateTag(name)
          setSelected(current => new Set([...current, tag.id]))
          setQuery('')
          return true
        } catch (failure) {
          setCreateError(tagErrorText(t, failure))
          return false
        } finally { setCreating(false) }
      }
      const choices = [['auto', t('statusAuto')], ...STATUS_CATEGORIES.map(value => [value, t(STATUS_LABEL_KEYS[value])])]
      const visible = tags.filter(tag => (!onlySelected || selected.has(tag.id)) && tagMatches(tag.name, query))
      return h(TagDialog, { t, tagCount: tags.length, title: t('bookTagsTitle'), subtitle: book.title || t('untitled'), onClose, busy },
        h('form', { className: 'bs-tag-form', onSubmit: event => {
          event.preventDefault()
          if (!busy) onSave({ status: status === 'auto' ? null : status, tags: Array.from(selected) })
        } },
          h('div', { className: 'bs-tag-section' },
            h('p', { className: 'bs-tag-section-title' }, t('statusLabel')),
            h('div', { className: 'bs-tag-status', role: 'group', 'aria-label': t('statusLabel') },
              choices.map(([value, label]) => h('button', { key: value, type: 'button', className: 'bs-tag-choice', disabled: busy,
                'aria-pressed': status === value, onClick: () => setStatus(value) }, label)))),
          h('div', { className: 'bs-tag-tools' },
            h(TagSearch, { t, value: query, onChange: setQuery }),
            h('button', { type: 'button', className: 'bs-tag-choice', disabled: !selected.size,
              'aria-pressed': onlySelected, onClick: () => { setOnlySelected(!onlySelected); setQuery('') } },
              t('selectedTags', { count: selected.size }))),
          h('div', { className: 'bs-tag-options', role: 'group', 'aria-label': t('tagsLabel') },
            visible.length ? visible.map(tag => h('button', {
              key: tag.id, type: 'button', className: 'bs-tag-choice', 'aria-pressed': selected.has(tag.id),
              disabled: busy || (full && !selected.has(tag.id)), onClick: () => toggle(tag.id),
            }, h('span', { className: 'bs-tag-check', 'aria-hidden': true }, selected.has(tag.id)
              ? svgIcon(14, h('path', { d: 'M4 12l5 5L20 6', strokeWidth: 3 })) : null),
            h('span', null, tag.name))) : h('p', { className: 'bs-tag-empty' }, t(tags.length ? 'noTagMatches' : 'tagsEmpty'))),
          full ? h('p', { className: 'bs-tag-empty', role: 'status' }, t('tagLimit', { max: TAG_LIMITS.maxPerBook }))
            : tags.length < TAG_LIMITS.maxTags && h(NewTag, { t, busy, onCreate: create }),
          (error || createError) && h('p', { className: 'bs-rename-error', role: 'alert' }, error || createError),
          h('div', { className: 'bs-apple-foot bs-tag-foot' },
            h('button', { type: 'button', className: 'bs-button', onClick: onClose, disabled: busy }, t('cancel')),
            h('button', { type: 'submit', className: 'bs-button bs-button-primary', disabled: busy }, saving ? t('saving') : t('save')))))
    }

    function TagManagerDialog({ t, tags, books, onClose, onCreate, onRename, onDelete }) {
      const [query, setQuery] = useState('')
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState('')
      const [edit, setEdit] = useState(null)
      const [confirm, setConfirm] = useState(null)
      const list = useRef(null)
      const counts = useMemo(() => {
        const values = new Map()
        for (const book of books) {
          for (const id of book.tags || []) values.set(id, (values.get(id) || 0) + 1)
        }
        return values
      }, [books])
      const cancel = () => { setEdit(null); setConfirm(null); setError('') }
      useLayoutEffect(() => {
        if (confirm) list.current?.querySelector('.bs-tag-confirm')?.scrollIntoView({ block: 'nearest' })
      }, [confirm])
      const run = async action => {
        if (busy) return false
        setBusy(true)
        setError('')
        try {
          const changed = await action()
          cancel()
          if (changed?.id) {
            setQuery('')
            requestAnimationFrame(() => {
              const row = Array.from(list.current?.children || []).find(item => item.dataset.id === changed.id)
              row?.scrollIntoView({ block: 'nearest' })
            })
          }
          return true
        } catch (failure) {
          setError(tagErrorText(t, failure))
          return false
        } finally { setBusy(false) }
      }
      const visible = tags.filter(tag => tagMatches(tag.name, query))
      const row = tag => {
        const editing = edit?.id === tag.id
        const count = counts.get(tag.id) || 0
        const rename = () => {
          if (!busy && edit.name.trim() && edit.name.trim() !== tag.name) void run(() => onRename(tag.id, edit.name.trim()))
        }
        return h('div', { key: tag.id, className: 'bs-tag-manage-row', 'data-id': tag.id },
          editing ? h(React.Fragment, null,
            h('input', { className: 'bs-rename-input', value: edit.name, autoFocus: true, readOnly: busy,
              'aria-label': t('tagNameLabel'), onFocus: event => event.target.select(),
              onChange: event => setEdit({ id: tag.id, name: Array.from(event.target.value).slice(0, TAG_LIMITS.maxNameLength).join('') }),
              onKeyDown: event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) rename() } }),
            h('button', { type: 'button', className: 'bs-button bs-button-primary', onClick: rename,
              disabled: busy || !edit.name.trim() || edit.name.trim() === tag.name }, t('save')),
            h('button', { type: 'button', className: 'bs-button', disabled: busy, onClick: cancel }, t('cancel')))
          : h(React.Fragment, null,
              h(TagIcon, { size: 15 }), h('span', { className: 'bs-tag-name' }, tag.name),
              h('span', { className: 'bs-tag-manage-count' }, t('tagBookCount', { count })),
              confirm === tag.id
                ? h('div', { className: 'bs-tag-confirm' },
                    h('span', null, t('deleteTagHint', { count })),
                    h('button', { type: 'button', className: 'bs-button', disabled: busy, onClick: cancel }, t('cancel')),
                    h('button', { type: 'button', className: 'bs-button bs-tag-danger', disabled: busy,
                      onClick: () => run(() => onDelete(tag.id)) }, t('confirmDeleteTag')))
                : h(React.Fragment, null,
                    h('button', { type: 'button', className: 'bs-icon-button', disabled: busy, title: t('renameTag'),
                      'aria-label': t('renameTag'), onClick: () => { cancel(); setEdit(tag) } },
                      svgIcon(16, h('path', { d: 'M4 16 16.7 3.3a2.6 2.6 0 0 1 3.7 3.7L7.7 19.7 3 21zM14.5 5.5l3.7 3.7M12 21h9' }))),
                    h('button', { type: 'button', className: 'bs-icon-button bs-tag-danger', disabled: busy,
                      onClick: () => { cancel(); setConfirm(tag.id) }, title: t('deleteTag'), 'aria-label': t('deleteTag') },
                      h(TrashIcon, { size: 16 })))))
      }
      return h(TagDialog, { t, tagCount: tags.length, title: t('manageTags'), subtitle: t('tagCount', { count: tags.length }), busy,
        onClose, onEscape: edit || confirm ? cancel : null },
        tags.length > 0 && h('div', { className: 'bs-tag-tools' },
          h(TagSearch, { t, value: query, readOnly: busy, onChange: value => { cancel(); setQuery(value) } })),
        h('div', { className: 'bs-tag-manage-list', ref: list },
          visible.length ? visible.map(row) : h('p', { className: 'bs-tag-empty' }, t(tags.length ? 'noTagMatches' : 'tagsEmpty'))),
        error && h('p', { className: 'bs-rename-error', role: 'alert' }, error),
        h('div', { className: 'bs-apple-foot bs-tag-foot' },
          h(NewTag, { t, busy, full: tags.length >= TAG_LIMITS.maxTags, onCreate: name => run(() => onCreate(name)) })))
    }


    function FinishBookDialog({ t, book, saving, error, onConfirm, onDismiss }) {
      useEffect(() => {
        const onKeyDown = (event) => {
          if (event.key !== 'Escape' || event.defaultPrevented || saving) return
          event.preventDefault()
          event.stopPropagation()
          onDismiss()
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [onDismiss, saving])

      return h(
        React.Fragment,
        null,
        h('div', { className: 'bs-apple-backdrop', onClick: saving ? undefined : onDismiss }),
        h(
          'div',
          {
            className: 'bs-apple-dialog bs-tag-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': t('finishPromptTitle'),
            onClick: (event) => event.stopPropagation(),
          },
          h(
            'header',
            { className: 'bs-apple-head' },
            h(
              'div',
              { className: 'bs-apple-heading' },
              h('h2', { className: 'bs-apple-title' }, t('finishPromptTitle')),
              h('p', { className: 'bs-apple-hint' }, book.title || t('untitled')),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'bs-icon-button',
                onClick: onDismiss,
                title: t('dismiss'),
                'aria-label': t('dismiss'),
                disabled: saving,
              },
              h(CloseIcon),
            ),
          ),
          h('p', { className: 'bs-finish-body' }, t('finishPromptBody', { title: book.title || t('untitled') })),
          error !== ''
            ? h('p', { className: 'bs-rename-error', role: 'alert', style: { margin: '0 18px 10px' } }, error)
            : null,
          h(
            'div',
            { className: 'bs-apple-foot bs-tag-foot' },
            h('button', { type: 'button', className: 'bs-button', onClick: onDismiss, disabled: saving }, t('finishPromptDismiss')),
            h(
              'button',
              { type: 'button', className: 'bs-button bs-button-primary', onClick: onConfirm, disabled: saving },
              saving ? t('saving') : t('finishPromptConfirm'),
            ),
          ),
        ),
      )
    }

    // Six fixed guide sections, each one heading plus one sentence from the
    // guide locale domain. Only the key names live here so the copy stays
    // translatable; the reading shortcut is the shelf's real page-turn keys.
    const GUIDE_SECTIONS = [
      { heading: 'guideImportTitle', body: 'guideImportBody' },
      { heading: 'guideReadingTitle', body: 'guideReadingBody', shortcut: 'guideReadingShortcut' },
      { heading: 'guideAnnotationsTitle', body: 'guideAnnotationsBody' },
      { heading: 'guideSpeechTitle', body: 'guideSpeechBody' },
      { heading: 'guideDiscussTitle', body: 'guideDiscussBody' },
      { heading: 'guideDataTitle', body: 'guideDataBody' },
    ]

    // First-run usage guide. It only explains the shelf, so it reuses the shared
    // apple-dialog skeleton (backdrop, head, scrolling body, foot) and hands the
    // keyboard over: focus moves into the dialog on open and returns to whatever
    // opened it — the header info button — when it closes. No entrance animation
    // is defined, so prefers-reduced-motion has nothing to suppress.
    function FeatureGuideDialog({ t, triggerRef, onClose }) {
      const dialogRef = useRef(null)
      const titleId = 'bs-guide-title'
      // The caller passes an inline arrow, so onClose has a new identity on every
      // shelf re-render (a grid re-measure, a reload, the defaults/capabilities
      // promises). Reading it through a ref keeps both effects below independent
      // of those renders: re-running one would re-focus the dialog container and
      // pull the user off the control they were on.
      const onCloseRef = useRef(onClose)
      useEffect(() => {
        onCloseRef.current = onClose
      }, [onClose])
      const onKeyDown = useCallback((event) => {
        if (event.key !== 'Escape' || event.defaultPrevented) return
        event.preventDefault()
        event.stopPropagation()
        onCloseRef.current()
      }, [])
      // Escape is a window listener with a stable handler, so it is installed
      // once per open instead of being torn down and re-added per render.
      useLayoutEffect(() => {
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [onKeyDown])
      // Layout effect keeps both focus moves in the same commit as the dialog:
      // it receives focus before the first paint and gives it back before the
      // removed dialog can be painted without it. The dialog only mounts while
      // it is open, so an empty dependency list is "once per open" — a shelf
      // re-render must not steal focus back to the container.
      useLayoutEffect(() => {
        const opener = document.activeElement
        dialogRef.current?.focus()
        return () => {
          // The trigger survives the dialog, so a keyboard user continues from
          // where they left off; a body target would drop them at the document.
          const target = opener && opener !== document.body ? opener : triggerRef?.current
          if (target && target.isConnected && typeof target.focus === 'function') target.focus()
        }
      }, [])
      return h(
        React.Fragment,
        null,
        h('div', { className: 'bs-apple-backdrop', onClick: onClose }),
        h(
          'section',
          {
            ref: dialogRef,
            className: 'bs-apple-dialog bs-guide-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-labelledby': titleId,
            tabIndex: -1,
            onClick: (event) => event.stopPropagation(),
          },
          h(
            'header',
            { className: 'bs-apple-head' },
            h(
              'div',
              { className: 'bs-apple-heading' },
              h('h2', { className: 'bs-apple-title', id: titleId }, t('guideTitle')),
              h('p', { className: 'bs-apple-hint' }, t('guideHint')),
            ),
            h(
              'button',
              { type: 'button', className: 'bs-icon-button', onClick: onClose, title: t('dismiss'), 'aria-label': t('dismiss') },
              h(CloseIcon),
            ),
          ),
          h(
            'div',
            { className: 'bs-guide-body' },
            GUIDE_SECTIONS.map((section) =>
              h(
                'section',
                { key: section.heading, className: 'bs-guide-section' },
                h('h3', { className: 'bs-guide-heading' }, t(section.heading)),
                h('p', { className: 'bs-guide-text' }, t(section.body)),
                section.shortcut
                  ? h('p', { className: 'bs-guide-shortcut' }, h('kbd', null, t(section.shortcut)))
                  : null,
              ),
            ),
          ),
          h(
            'div',
            { className: 'bs-apple-foot bs-tag-foot' },
            h('button', { type: 'button', className: 'bs-button bs-button-primary', onClick: onClose }, t('guideDone')),
          ),
        ),
      )
    }

    function ErrorPanel({ t, message, onRetry }) {
      return h(
        'div',
        { className: 'bs-center' },
        h('div', { className: 'bs-empty-icon' }, h(AlertIcon)),
        h('h2', { className: 'bs-empty-title' }, t('loadFailedTitle')),
        h('p', { className: 'bs-empty-text' }, message),
        h('p', { className: 'bs-empty-text' }, t('serviceHint')),
        h('button', { type: 'button', className: 'bs-button', onClick: onRetry }, t('retry')),
      )
    }

    // View navigation belongs to the plugin lifetime, not a mounted main slot.
    // Durable per-book progress/settings continue to belong to the Host.
    function useShelfView(viewState, key) {
      const [value, setValue] = useState(() => viewState[key])
      const update = useCallback((next) => {
        viewState[key] = next
        setValue(next)
      }, [viewState, key])
      return [value, update]
    }

    // Set the cover grid from the measured row width: fixed 20px gutters, one
    // more column whenever the cards would outgrow a comfortable 196px, and a
    // 164px floor so a column is dropped rather than squeezed. The column count
    // depends on the row width only — never on how many books are visible — so a
    // shelf that does not fill its last row keeps normal-sized covers instead of
    // stretching a handful of cards across the panel.
    const SHELF_GRID_GAP = 20
    const SHELF_CARD_MIN = 164
    const SHELF_CARD_MAX = 196
    function shelfCoverColumns(width, count) {
      if (!(width > 0) || !(count > 0)) return 0
      const maxColumns = Math.max(1, Math.floor((width + SHELF_GRID_GAP) / (SHELF_CARD_MIN + SHELF_GRID_GAP)))
      let columns = Math.max(1, Math.min(maxColumns, Math.ceil((width + SHELF_GRID_GAP) / (SHELF_CARD_MAX + SHELF_GRID_GAP))))
      while (columns > 1) {
        const card = (width - SHELF_GRID_GAP * (columns - 1)) / columns
        if (card >= SHELF_CARD_MIN) break
        columns -= 1
      }
      return columns
    }

    // A page load can mount the shelf panel more than once (panel switch), and
    // the first-run tour is per visit, not per mount: one attempt per page is
    // enough even when private mode blocks the marker write.
    let guideShownThisSession = false

    function Bookshelf(props) {
      const [shelfTheme, setShelfTheme] = useAppearance('shelf')
      const [readerTheme, setReaderTheme] = useAppearance('reader')
      const t = props.t
      const viewState = props.viewState
      useState(() => {
        try {
          const key = ['bookshelf', 'open', 'v1'].join('.')
          const request = JSON.parse(sessionStorage.getItem(key) || 'null')
          if (request && typeof request.bookId === 'string' && request.bookId) {
            viewState.openBookId = request.bookId
            sessionStorage.removeItem(key)
          }
        } catch { /* Storage may be unavailable; ordinary tab restoration still works. */ }
        return null
      })
      const [books, setBooks] = useState(null)
      const [loading, setLoading] = useState(true)
      const [error, setError] = useState('')
      const [reload, setReload] = useState(0)
      const [openBookId, setOpenBookId] = useShelfView(viewState, 'openBookId')
      const open = Array.isArray(books) ? books.find((book) => book.id === openBookId) || null : null
      const setOpen = useCallback((book) => setOpenBookId(book ? book.id : null), [setOpenBookId])
      const [busy, setBusy] = useState(null)
      const [notice, setNotice] = useState(null)
      const [deleteTarget, setDeleteTarget] = useState(null)
      const [deleting, setDeleting] = useState(false)
      const [dragging, setDragging] = useState(false)
      const fileInputRef = useRef(null)
      const [query, setStoredQuery] = useShelfView(viewState, 'query')
      const [sortMode, setStoredSort] = useShelfView(viewState, 'sortMode')
      const [category, setStoredCategory] = useShelfView(viewState, 'category')
      const [layout, setStoredLayout] = useShelfView(viewState, 'layout')
      const activeLayout = layout === 'list' ? 'list' : 'grid'
      const [tagDefinitions, setTagDefinitions] = useState([])
      const [finishPrompt, setFinishPrompt] = useState(null)
      const [finishSaving, setFinishSaving] = useState(false)
      const [finishError, setFinishError] = useState('')
      const [tagTarget, setTagTarget] = useState(null)
      const [audioBook, setAudioBook] = useState(null)
      const [settingsInitialTab, setSettingsInitialTab] = useState('reading')
      const [tagSaving, setTagSaving] = useState(false)
      const [tagError, setTagError] = useState('')
      const [tagsOpen, setTagsOpen] = useState(false)
      // The guide marker is read once per page load: the flag below makes the
      // auto-open happen at most once even when the panel remounts, and it lets
      // a blocked localStorage still open the tour once instead of erroring.
      const [guideOpen, setGuideOpen] = useState(false)
      const guideAttemptedRef = useRef(false)
      const guideTriggerRef = useRef(null)
      const shelfScrollRef = useRef(null)
      const gridRef = useRef(null)
      const [gridWidth, setGridWidth] = useState(0)
      useLayoutEffect(() => {
        if (activeLayout !== 'grid') return undefined
        const node = gridRef.current
        if (node === null) return undefined
        const measure = () => setGridWidth(node.getBoundingClientRect().width)
        measure()
        if (typeof ResizeObserver !== 'function') {
          window.addEventListener('resize', measure)
          return () => window.removeEventListener('resize', measure)
        }
        const observer = new ResizeObserver(measure)
        observer.observe(node)
        return () => observer.disconnect()
      }, [activeLayout, books])
      const setQuery = useCallback((value) => {
        viewState.scrollTop = 0
        if (shelfScrollRef.current) shelfScrollRef.current.scrollTop = 0
        setStoredQuery(value)
      }, [viewState, setStoredQuery])
      const setSortMode = useCallback((value) => {
        viewState.scrollTop = 0
        if (shelfScrollRef.current) shelfScrollRef.current.scrollTop = 0
        setStoredSort(value)
      }, [viewState, setStoredSort])
      const setCategory = useCallback((value) => {
        viewState.scrollTop = 0
        if (shelfScrollRef.current) shelfScrollRef.current.scrollTop = 0
        setStoredCategory(value)
      }, [viewState, setStoredCategory])
      const setLayout = useCallback((value) => {
        const next = value === 'list' ? 'list' : 'grid'
        viewState.scrollTop = 0
        if (shelfScrollRef.current) shelfScrollRef.current.scrollTop = 0
        setStoredLayout(next)
        storeLayout(next)
      }, [viewState, setStoredLayout])
      const [appleOpen, setAppleOpen] = useState(false)
      const [capabilities, setCapabilities] = useState(null)
      const [appleBooksEnabled, setAppleBooksEnabled] = useState(() => {
        try { return localStorage.getItem(APPLE_BOOKS_ENABLED_KEY) !== '0' } catch { return true }
      })
      const updateAppleBooksEnabled = useCallback((value) => {
        const enabled = Boolean(value)
        setAppleBooksEnabled(enabled)
        try { if (enabled) localStorage.removeItem(APPLE_BOOKS_ENABLED_KEY); else localStorage.setItem(APPLE_BOOKS_ENABLED_KEY, '0') } catch {}
      }, [])
      const appleBooksAvailable = capabilities?.appleBooks === true
      const [linkOpen, setLinkOpen] = useState(false)
      const [renameState, setRenameState] = useState(null)
      const [renameSaving, setRenameSaving] = useState(false)
      const [renameError, setRenameError] = useState('')
      const [settingsOpen, setSettingsOpen] = useState(false)
      const [defaultReadingSettings, setDefaultReadingSettings] = useState(null)
      const [discussionWorkspace, setDiscussionWorkspace] = useState(() => {
        try { return localStorage.getItem(DISCUSSION_WORKSPACE_KEY) || '' } catch { return '' }
      })
      const updateDiscussionWorkspace = useCallback((value) => {
        const id = typeof value === 'string' ? value : ''
        setDiscussionWorkspace(id)
        try { if (id === '') localStorage.removeItem(DISCUSSION_WORKSPACE_KEY); else localStorage.setItem(DISCUSSION_WORKSPACE_KEY, id) } catch {}
      }, [])
      const presetWorkspace = Array.isArray(props.workspaces)
        ? props.workspaces.find((item) => item && item.workspaceId === discussionWorkspace)
        : undefined
      const coverAttemptsRef = useRef(new Set())
      const defaultsRef = useRef(null)
      const base = useMemo(() => transportBase(), [])
      const effectiveDefaults = defaultReadingSettings || DEFAULT_READING_SETTINGS
      const closeReader = useCallback(
        async (percent, flush) => {
          const book = open
          // Preserve the Back intent if DSH switches panels while the save is
          // still pending. Keep the mounted reader available on a failed save.
          viewState.openBookId = null
          if (flush && !(await flush())) {
            if (viewState.openBookId === null) viewState.openBookId = book?.id ?? null
            return
          }
          if (viewState.openBookId !== null) return
          setOpen(null)
          if (book === null) {
            setReload((value) => value + 1)
            return
          }
          // The reader flushed its last page before calling back; wait for that
          // write so the refreshed list already reflects where reading stopped.
          const pending = stateWrites.get(resourceUrl(base, `${API_ROOT}/books/${book.id}/state`))
          if (pending) await pending.catch(() => undefined)
          setReload((value) => value + 1)
          if (typeof percent === 'number' && percent >= FINISHED_PERCENT && book.status !== 'finished') {
            setFinishError('')
            setFinishSaving(false)
            setFinishPrompt(book)
          }
        },
        [base, open, setOpen, viewState],
      )

      useEffect(() => {
        if (books === null) return
        if (openBookId !== null && !books.some((book) => book.id === openBookId)) setOpenBookId(null)
        if (shelfScrollRef.current) shelfScrollRef.current.scrollTop = viewState.scrollTop
      }, [books, openBookId, setOpenBookId, viewState])

      const openRename = useCallback((book, field) => {
        setRenameError('')
        setRenameState({ book, field })
      }, [])

      const closeRename = useCallback(() => {
        if (renameSaving) return
        setRenameState(null)
        setRenameError('')
      }, [renameSaving])

      const saveRename = useCallback(
        async (values) => {
          if (renameState === null) return
          setRenameSaving(true)
          setRenameError('')
          try {
            await requestJson(base, `/books/${renameState.book.id}`, {
              method: 'PATCH',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(values),
            })
            setRenameState(null)
            setNotice({ kind: 'ok', text: t('renamed') })
            setReload((value) => value + 1)
          } catch (failure) {
            setRenameError(t('renameFailed', { message: failure instanceof Error ? failure.message : String(failure) }))
          } finally {
            setRenameSaving(false)
          }
        },
        [base, renameState, t],
      )

      // ---------------------------------------------------------- tag edits
      const openBookTags = useCallback((book) => {
        setTagError('')
        setTagTarget(book)
      }, [])

      const closeBookTags = useCallback(() => {
        if (tagSaving) return
        setTagTarget(null)
        setTagError('')
      }, [tagSaving])

      const createTag = useCallback(
        async (name) => {
          const payload = await requestJson(base, '/tags', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ name }),
          })
          const tag = payload && payload.tag
          if (!tag || typeof tag.id !== 'string') throw new Error(t('tagRequestFailed'))
          setTagDefinitions((current) => (current.some((entry) => entry.id === tag.id) ? current : [...current, tag]))
          return tag
        },
        [base, t],
      )

      const renameTag = useCallback(
        async (id, name) => {
          const payload = await requestJson(base, `/tags/${id}`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ name }),
          })
          const tag = payload && payload.tag
          if (!tag || typeof tag.id !== 'string') throw new Error(t('tagRequestFailed'))
          setTagDefinitions((current) => current.map((entry) => (entry.id === tag.id ? tag : entry)))
          return tag
        },
        [base, t],
      )

      const deleteTag = useCallback(
        async (id) => {
          const payload = await requestJson(base, `/tags/${id}`, { method: 'DELETE' })
          setTagDefinitions((current) => current.filter((entry) => entry.id !== id))
          setBooks(current => current?.map(book => book.tags?.includes(id)
            ? { ...book, tags: book.tags.filter(tag => tag !== id) } : book) ?? current)
          if (category === `tag:${id}`) setCategory('all')
          return payload
        },
        [base, category, setCategory],
      )

      const saveBookTags = useCallback(
        async (values) => {
          if (tagTarget === null) return
          setTagSaving(true)
          setTagError('')
          try {
            await requestJson(base, `/books/${tagTarget.id}`, {
              method: 'PATCH',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(values),
            })
            setTagTarget(null)
            setNotice({ kind: 'ok', text: t('tagsSaved') })
            setReload((value) => value + 1)
          } catch (failure) {
            setTagError(t('tagsSaveFailed', { message: failure instanceof Error ? failure.message : String(failure) }))
          } finally {
            setTagSaving(false)
          }
        },
        [base, tagTarget, t],
      )

      // ------------------------------------------------------- finish prompt
      const dismissFinishPrompt = useCallback(() => {
        if (finishSaving) return
        setFinishPrompt(null)
        setFinishError('')
      }, [finishSaving])

      const confirmFinished = useCallback(async () => {
        if (finishPrompt === null || finishSaving) return
        setFinishSaving(true)
        setFinishError('')
        try {
          await requestJson(base, `/books/${finishPrompt.id}`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ status: 'finished' }),
          })
          setFinishPrompt(null)
          setNotice({ kind: 'ok', text: t('markedFinished') })
          setReload((value) => value + 1)
        } catch (failure) {
          setFinishError(
            t('finishPromptSaveFailed', { message: failure instanceof Error ? failure.message : String(failure) }),
          )
        } finally {
          setFinishSaving(false)
        }
      }, [base, finishPrompt, finishSaving, t])

      useEffect(() => {
        if (books === null) return
        if (typeof category !== 'string' || category === 'all') return
        if (category.startsWith('tag:')) {
          const id = category.slice('tag:'.length)
          if (!tagDefinitions.some((tag) => tag.id === id)) setCategory('all')
          return
        }
        if (!STATUS_CATEGORIES.includes(category)) setCategory('all')
      }, [books, category, tagDefinitions, setCategory])

      useEffect(() => {
        let cancelled = false
        setLoading(true)
        setError('')
        requestJson(base, '/books')
          .then((payload) => {
            if (cancelled) return
            setBooks(Array.isArray(payload && payload.books) ? payload.books : [])
            if (payload?.stateUnavailable) setNotice({ kind: 'error', text: t('shelfStateUnavailable') })
            setTagDefinitions(Array.isArray(payload && payload.tags) ? payload.tags : [])
          })
          .catch((failure) => {
            if (cancelled) return
            setError(failure instanceof TypeError ? t('serviceUnreachable') : failure instanceof Error ? failure.message : String(failure))
          })
          .finally(() => {
            if (!cancelled) setLoading(false)
          })
        return () => {
          cancelled = true
        }
      }, [base, reload])

      // First-run guide: only after the list actually loaded — never on the
      // loading or error state — and never over the reader or another dialog,
      // because at first load the only dialog that can already be open is the
      // restored reader. The attempt is spent either way, so a later remount or
      // a return from a book cannot pop the tour mid-session.
      useEffect(() => {
        if (loading || error !== '' || books === null) return
        if (guideAttemptedRef.current || guideShownThisSession) return
        guideAttemptedRef.current = true
        guideShownThisSession = true
        if (open !== null) return
        let seen = false
        try { seen = localStorage.getItem(GUIDE_SEEN_KEY) !== null } catch { /* Private mode: open once per session. */ }
        if (seen) return
        // Write the marker as the dialog opens; a blocked write still shows the
        // guide and is retried silently on the next page load.
        try { localStorage.setItem(GUIDE_SEEN_KEY, '1') } catch {}
        setGuideOpen(true)
      }, [loading, error, books, open])

      useEffect(() => {
        let cancelled = false
        readDefaults(base)
          .then((value) => {
            if (cancelled || defaultsRef.current !== null) return
            const next = { ...DEFAULT_READING_SETTINGS, ...value }
            defaultsRef.current = next
            setDefaultReadingSettings(next)
          })
          .catch((failure) => {
            if (cancelled || defaultsRef.current !== null) return
            console.error('bookshelf: could not load default reading settings', failure)
            defaultsRef.current = { ...DEFAULT_READING_SETTINGS }
            setDefaultReadingSettings({ ...DEFAULT_READING_SETTINGS })
          })
        return () => {
          cancelled = true
        }
      }, [base])

      useEffect(() => {
        let cancelled = false
        requestJson(base, '/capabilities')
          .then((value) => { if (!cancelled) setCapabilities(value && typeof value === 'object' ? value : { appleBooks: false }) })
          .catch((failure) => {
            if (cancelled) return
            console.error('bookshelf: could not load platform capabilities', failure)
            setCapabilities({ appleBooks: false })
          })
        return () => { cancelled = true }
      }, [base])

      const updateDefaultSettings = useCallback(
        (patch) => {
          const current = defaultsRef.current || DEFAULT_READING_SETTINGS
          const next = { ...current, ...patch }
          defaultsRef.current = next
          setDefaultReadingSettings(next)
          writeDefaults(base, next).catch((failure) => {
            if (next !== defaultsRef.current) return
            setNotice({
              kind: 'error',
              text: t('defaultsSaveFailed', { message: failure instanceof Error ? failure.message : String(failure) }),
            })
          })
        },
        [base, t],
      )

      useEffect(() => {
        if (notice === null) return undefined
        const timer = setTimeout(() => setNotice(null), 6500)
        return () => clearTimeout(timer)
      }, [notice])

      useEffect(() => {
        const root = shelfScrollRef.current
        if (!root || openBookId || !books) return undefined
        const cards = root.querySelectorAll('[data-cover-book]')
        if (!cards.length) return undefined
        const visible = new Set()
        let active = null, disposed = false
        const pump = async () => {
          if (active || disposed) return
          for (const id of visible) {
            if (coverAttemptsRef.current.has(id)) continue
            const controller = new AbortController()
            const { signal } = controller
            active = { id, controller }
            try {
              const response = await fetch(resourceUrl(base, `${API_ROOT}/books/${id}/file`), { signal })
              if (!response.ok) continue
              const bytes = new Uint8Array(await response.arrayBuffer())
              const module = await loadEpubModule(base)
              if (signal.aborted) continue
              const image = module.readEpubCover(bytes)
              const cover = image && await putBookCover(base, id, image, signal)
              if (cover && !signal.aborted) {
                setBooks(current => current.map(book => book.id === id ? { ...book, cover } : book))
                return // The updated book list restarts observation after this render.
              }
            } catch (failure) {
              if (!signal.aborted) console.error('bookshelf: could not extract an EPUB cover', failure)
            } finally {
              if (!signal.aborted) coverAttemptsRef.current.add(id)
              active = null
            }
            if (disposed) break
          }
        }
        const update = (id, shown) => {
          if (shown) visible.add(id)
          else {
            visible.delete(id)
            if (active?.id === id) active.controller.abort()
          }
        }
        let stop
        if (typeof IntersectionObserver === 'function') {
          const observer = new IntersectionObserver(entries => {
            for (const entry of entries) update(entry.target.dataset.coverBook, entry.isIntersecting)
            void pump()
          }, { root })
          for (const card of cards) observer.observe(card)
          stop = () => observer.disconnect()
        } else {
          const measure = () => {
            const bounds = root.getBoundingClientRect()
            for (const card of cards) {
              const rect = card.getBoundingClientRect()
              update(card.dataset.coverBook, rect.width > 0 && rect.bottom > bounds.top && rect.top < bounds.bottom)
            }
            void pump()
          }
          measure()
          root.addEventListener('scroll', measure)
          window.addEventListener('resize', measure)
          stop = () => { root.removeEventListener('scroll', measure); window.removeEventListener('resize', measure) }
        }
        return () => { disposed = true; visible.clear(); stop(); active?.controller.abort() }
      }, [books, base, openBookId, query, category, sortMode, activeLayout, error, tagDefinitions])

      useEffect(() => {
        if (deleteTarget === null) return undefined
        const onKeyDown = (event) => {
          if (event.key !== 'Escape' || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
          event.preventDefault()
          setDeleteTarget(null)
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [deleteTarget])

      const importFiles = useCallback(
        async (fileList) => {
          const files = Array.from(fileList || []).filter((file) => file && typeof file.arrayBuffer === 'function')
          if (files.length === 0) return
          let imported = 0
          let failure = ''
          for (const file of files) {
            setBusy(file.name)
            try {
              const format = formatOf(file)
              if (format === null) throw new Error(t('unsupportedFile', { name: file.name }))
              if (file.size > MAX_IMPORT_BYTES) throw new Error(t('tooLarge', { name: file.name }))
              const bytes = new Uint8Array(await file.arrayBuffer())
              let title = file.name || ''
              let author = ''
              let epubModule = null
              if (format === 'epub') {
                try {
                  epubModule = await loadEpubModule(base)
                  const metadata = epubModule.readEpubMetadata(bytes)
                  if (metadata.title) title = metadata.title
                  if (metadata.author) author = metadata.author
                } catch {
                  // Keep the filename title; the reader reports a parse failure later.
                }
              }
              const query = new URLSearchParams({
                name: file.name || `${title}.${format}`,
                title,
                author,
                format,
              })
              const response = await fetch(resourceUrl(base, `${API_ROOT}/books?${query.toString()}`), {
                method: 'POST',
                headers: { 'content-type': 'application/octet-stream' },
                body: bytes,
              })
              const payload = await parseResponse(response)
              if (epubModule !== null && payload && payload.book && payload.book.id) {
                try {
                  const cover = typeof epubModule.readEpubCover === 'function' ? epubModule.readEpubCover(bytes) : null
                  if (cover) await putBookCover(base, payload.book.id, cover)
                } catch {
                  // A missing cover must not fail the import.
                }
              }
              imported += 1
            } catch (importFailure) {
              failure = importFailure instanceof TypeError ? t('serviceUnreachable') : importFailure instanceof Error ? importFailure.message : String(importFailure)
            }
          }
          setBusy(null)
          if (imported > 0) {
            setNotice({ kind: 'ok', text: t('importedCount', { count: imported }) })
            setReload((value) => value + 1)
          }
          if (failure !== '') setNotice({ kind: 'error', text: t('importFailed', { message: failure }) })
        },
        [base, t],
      )

      const pickFiles = useCallback(() => {
        if (busy !== null) return
        const input = fileInputRef.current
        if (input === null) return
        // Reset first so choosing the same file twice still fires `change`.
        input.value = ''
        input.click()
      }, [busy])

      const onFileInputChange = useCallback(
        (event) => {
          // Copy the FileList before resetting the input: resetting clears the
          // live list and would import nothing.
          const files = Array.from(event.currentTarget.files || [])
          event.currentTarget.value = ''
          void importFiles(files)
        },
        [importFiles],
      )

      const removeBook = useCallback(
        async (book) => {
          setDeleting(true)
          try {
            await requestJson(base, `/books/${book.id}`, { method: 'DELETE' })
            setBooks((values) => (Array.isArray(values) ? values.filter((entry) => entry.id !== book.id) : values))
            setDeleteTarget(null)
            setNotice({ kind: 'ok', text: t('deleted') })
          } catch (failure) {
            setNotice({
              kind: 'error',
              text: t('deleteFailed', { message: failure instanceof Error ? failure.message : String(failure) }),
            })
          } finally {
            setDeleting(false)
          }
        },
        [base, t],
      )

      const onDragEnter = useCallback((event) => {
        if (!event.dataTransfer || !Array.from(event.dataTransfer.types || []).includes('Files')) return
        event.preventDefault()
        setDragging(true)
      }, [])

      const onDragOver = useCallback((event) => {
        if (!event.dataTransfer || !Array.from(event.dataTransfer.types || []).includes('Files')) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
      }, [])

      const onDragLeave = useCallback((event) => {
        if (event.relatedTarget && event.currentTarget.contains(event.relatedTarget)) return
        setDragging(false)
      }, [])

      const onDrop = useCallback(
        (event) => {
          if (!event.dataTransfer) return
          event.preventDefault()
          setDragging(false)
          void importFiles(event.dataTransfer.files)
        },
        [importFiles],
      )

      if (open !== null) {
        const Reader = open.format === 'pdf' ? PdfReader : EpubReader
        // Resolve defaults before mounting; an early mount would freeze fallback
        // settings until the next open when the defaults request finishes later.
        if (open.format === 'epub' && defaultReadingSettings === null) {
          return h('div', { className: 'bs-root', ...themeProps(readerTheme) }, h('style', null, CSS), h(ReaderState, { message: t('loading') }))
        }
        return h(Reader, { key: open.id, t, book: open, readerTheme, setReaderTheme, onBack: closeReader, defaultSettings: effectiveDefaults, discussion: props.discussion, workspaces: props.workspaces, discussionWorkspace: presetWorkspace ? presetWorkspace.workspaceId : '' })
      }

      const count = Array.isArray(books) ? books.length : 0
      const isBusy = busy !== null
      const normalizedQuery = query.trim().toLocaleLowerCase()
      // Category counts ignore the search box: a tab always reports how many
      // books it holds, while the grid below narrows with the query.
      const statusCounts = { unread: 0, reading: 0, finished: 0 }
      const tagCounts = new Map()
      if (Array.isArray(books)) {
        for (const book of books) {
          if (STATUS_CATEGORIES.includes(book.status)) statusCounts[book.status] += 1
          for (const id of Array.isArray(book.tags) ? book.tags : []) tagCounts.set(id, (tagCounts.get(id) || 0) + 1)
        }
      }
      const categoryTabs = [
        { key: 'all', label: t('categoryAll'), count },
        ...STATUS_CATEGORIES.map((status) => ({
          key: status,
          label: t(STATUS_LABEL_KEYS[status]),
          count: statusCounts[status],
        })),
        ...tagDefinitions.map((tag) => ({
          key: `tag:${tag.id}`,
          label: tag.name,
          count: tagCounts.get(tag.id) || 0,
        })),
      ]
      const activeCategory = typeof category === 'string' && category !== '' ? category : 'all'
      const matchesCategory = (book) => {
        if (activeCategory === 'all') return true
        if (activeCategory.startsWith('tag:')) {
          return Array.isArray(book.tags) && book.tags.includes(activeCategory.slice('tag:'.length))
        }
        return book.status === activeCategory
      }
      const visibleBooks = (() => {
        const source = Array.isArray(books) ? books : []
        const inCategory = source.filter(matchesCategory)
        const filtered =
          normalizedQuery === ''
            ? inCategory
            : inCategory.filter((book) =>
                `${book.title || ''} ${book.author || ''} ${book.name || ''}`.toLocaleLowerCase().includes(normalizedQuery),
              )
        return sortBookList(filtered, sortMode)
      })()
      const shelfColumns = activeLayout === 'grid' ? shelfCoverColumns(gridWidth, visibleBooks.length) : 0
      const shelfCardWidth = shelfColumns > 0
        ? (gridWidth - SHELF_GRID_GAP * (shelfColumns - 1)) / shelfColumns
        : 0
      const showLoading = loading && books === null
      const showEmpty = !loading && error === '' && books !== null && books.length === 0
      const showCategoryEmpty =
        !loading && error === '' && books !== null && books.length > 0 && visibleBooks.length === 0 && normalizedQuery === ''
      const showNoResults =
        !loading && error === '' && books !== null && books.length > 0 && visibleBooks.length === 0 && normalizedQuery !== ''
      const bookViewProps = (book) => ({
        key: book.id,
        book,
        base,
        t,
        onOpen: (value) => { setGuideOpen(false); setOpen(value) },
        onDelete: removeBook,
        onAskDelete: (value) => setDeleteTarget(value),
        onCancelDelete: () => setDeleteTarget(null),
        onRename: openRename,
        onEditTags: openBookTags,
        onGenerateAudio: (value) => setAudioBook(value),
        confirming: deleteTarget !== null && deleteTarget.id === book.id,
        deleting: deleting && deleteTarget !== null && deleteTarget.id === book.id,
      })

      return h(
        'div',
        {
          className: 'bs-shelf bs-root',
          ...themeProps(shelfTheme),
          'data-layout': activeLayout,
          onDragEnter,
          onDragOver,
          onDragLeave,
          onDrop,
        },
        h('style', { key: 'style' }, CSS),
        h('input', {
          key: 'file-input',
          ref: fileInputRef,
          className: 'bs-file-input',
          type: 'file',
          accept: '.epub,.pdf,application/pdf,application/epub+zip',
          multiple: true,
          tabIndex: -1,
          'aria-hidden': 'true',
          onChange: onFileInputChange,
        }),
        dragging
          ? h(
              'div',
              { className: 'bs-drop', key: 'drop' },
              h(PlusIcon, { size: 22 }),
              h('span', null, t('dropHint')),
            )
          : null,
        h(
          'header',
          { className: 'bs-header' },
          h(
            'div',
            { className: 'bs-heading' },
            h('h1', { className: 'bs-title' }, t('title')),
            h(
              'p',
              { className: 'bs-subtitle' },
              isBusy
                ? t('importingFile', { name: busy })
                : count > 0
                  ? normalizedQuery !== ''
                    ? t('searchCount', { shown: visibleBooks.length, total: count })
                    : t('bookCount', { count })
                  : t('subtitle'),
            ),
          ),
          h(
            'div',
            { className: 'bs-header-actions' },
            appleBooksAvailable && appleBooksEnabled
              ? h(
                  'button',
                  {
                    type: 'button',
                    className: 'bs-button bs-apple-button',
                    onClick: () => setAppleOpen(true),
                    disabled: isBusy,
                    title: t('importAppleBooks'),
                    'aria-label': t('importAppleBooks'),
                  },
                  h(BookIcon, { size: 14 }),
                  h('span', { className: 'bs-apple-button-label' }, t('appleBooks')),
                )
              : null,
            h(ImportMenu, {
              t,
              disabled: isBusy,
              busy: isBusy,
              onPickFiles: pickFiles,
              onLinkFolder: () => setLinkOpen(true),
            }),
            h(
              'button',
              {
                type: 'button',
                className: 'bs-icon-button',
                onClick: () => setTagsOpen(true),
                disabled: isBusy,
                title: t('manageTags'),
                'aria-label': t('manageTags'),
              },
              h(TagIcon),
            ),
            h(
              'button',
              {
                ref: guideTriggerRef,
                type: 'button',
                className: 'bs-icon-button bs-guide-trigger',
                onClick: () => setGuideOpen(true),
                'aria-haspopup': 'dialog',
                'aria-expanded': guideOpen,
                title: t('guideOpen'),
                'aria-label': t('guideOpen'),
              },
              h(InfoIcon),
            ),
            h(
              'button',
              {
                type: 'button',
                className: 'bs-icon-button',
                onClick: () => {
                  setSettingsInitialTab('reading')
                  setSettingsOpen(true)
                },
                'aria-haspopup': 'dialog',
                'aria-expanded': settingsOpen,
                title: t('shelfSettings'),
                'aria-label': t('shelfSettings'),
              },
              h(SettingsIcon),
            ),
          ),
        ),
        count > 0 ? h(ShelfCategories, { t, tabs: categoryTabs, active: activeCategory, onSelect: setCategory }) : null,
        count > 0
          ? h(
              'div',
              { className: 'bs-shelf-tools' },
              h(
                'div',
                { className: 'bs-search' },
                h(SearchIcon),
                h('input', {
                  type: 'text',
                  className: 'bs-search-input',
                  value: query,
                  placeholder: t('searchPlaceholder'),
                  'aria-label': t('searchPlaceholder'),
                  spellCheck: false,
                  onChange: (event) => setQuery(event.target.value),
                  onKeyDown: (event) => {
                    if (event.key === 'Escape' && query !== '') {
                      event.preventDefault()
                      event.stopPropagation()
                      setQuery('')
                    }
                  },
                }),
                query !== ''
                  ? h(
                      'button',
                      {
                        type: 'button',
                        className: 'bs-search-clear',
                        onClick: () => setQuery(''),
                        title: t('clearSearch'),
                        'aria-label': t('clearSearch'),
                      },
                      h(CloseIcon, { size: 13 }),
                    )
                  : null,
              ),
              h(
                'label',
                { className: 'bs-sort' },
                h('span', { className: 'bs-sort-label' }, t('sortBy')),
                h(
                  'select',
                  {
                    className: 'bs-sort-select',
                    value: sortMode,
                    'aria-label': t('sortBy'),
                    onChange: (event) => setSortMode(event.target.value),
                  },
                  h('option', { value: 'added' }, t('sortAdded')),
                  h('option', { value: 'read' }, t('sortRead')),
                  h('option', { value: 'title' }, t('sortTitle')),
                  h('option', { value: 'author' }, t('sortAuthor')),
                ),
              ),
              h(
                'div',
                { className: 'bs-layout-toggle', role: 'group', 'aria-label': t('layoutLabel') },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'bs-layout-button',
                    'aria-pressed': activeLayout === 'grid',
                    title: t('layoutCover'),
                    'aria-label': t('layoutCover'),
                    onClick: () => setLayout('grid'),
                  },
                  h(GridIcon),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'bs-layout-button',
                    'aria-pressed': activeLayout === 'list',
                    title: t('layoutList'),
                    'aria-label': t('layoutList'),
                    onClick: () => setLayout('list'),
                  },
                  h(ListIcon, { size: 16 }),
                ),
              ),
            )
          : null,
        notice !== null
          ? h(
              'div',
              { className: `bs-banner bs-banner-${notice.kind}`, role: 'status', 'aria-live': 'polite' },
              h('span', null, notice.text),
              h(
                'button',
                { type: 'button', className: 'bs-banner-close', onClick: () => setNotice(null), 'aria-label': t('dismiss') },
                h(CloseIcon),
              ),
            )
          : null,
        h(
          'div',
          {
            className: 'bs-scroll',
            ref: shelfScrollRef,
            onScroll: (event) => { if (books !== null) viewState.scrollTop = event.currentTarget.scrollTop },
          },
          showLoading
            ? h('div', { className: 'bs-center' }, h(Spinner), h('div', { className: 'bs-empty-text' }, t('loading')))
            : error !== ''
              ? h(ErrorPanel, { t, message: t('loadFailed', { message: error }), onRetry: () => setReload((value) => value + 1) })
              : showEmpty
                ? h(
                    'div',
                    { className: 'bs-center' },
                    h('div', { className: 'bs-empty-icon' }, h(BookIcon, { size: 28 })),
                    h('h2', { className: 'bs-empty-title' }, t('emptyTitle')),
                    h('p', { className: 'bs-empty-text' }, t('emptyHint')),
                    h(
                      'div',
                      { className: 'bs-empty-actions' },
                      h(ImportMenu, {
                        t,
                        busy: isBusy,
                        onPickFiles: pickFiles,
                        onLinkFolder: () => setLinkOpen(true),
                      }),
                    ),
                  )
                : showCategoryEmpty
                  ? h(
                      'div',
                      { className: 'bs-center' },
                      h('div', { className: 'bs-empty-icon' }, h(BookIcon, { size: 28 })),
                      h('h2', { className: 'bs-empty-title' }, t('emptyCategoryTitle')),
                      h('p', { className: 'bs-empty-text' }, t('emptyCategoryHint')),
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'bs-button',
                          onClick: () => {
                            setCategory('all')
                            setQuery('')
                          },
                        },
                        t('showAllBooks'),
                      ),
                    )
                  : showNoResults
                  ? h(
                      'div',
                      { className: 'bs-center' },
                      h('div', { className: 'bs-empty-icon' }, h(SearchIcon, { size: 26 })),
                      h('h2', { className: 'bs-empty-title' }, t('noResults')),
                      h('p', { className: 'bs-empty-text' }, t('noResultsHint')),
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'bs-button',
                          onClick: () => {
                            setQuery('')
                            setSortMode('added')
                          },
                        },
                        t('clearFilters'),
                      ),
                    )
                  : activeLayout === 'list'
                    ? h(
                        'div',
                        { className: 'bs-list', role: 'list' },
                        visibleBooks.map((book) => h(BookRow, bookViewProps(book))),
                      )
                    : h(
                        'div',
                        {
                          className: 'bs-grid',
                          ref: gridRef,
                          style: shelfColumns > 0
                            ? { gridTemplateColumns: `repeat(${shelfColumns}, ${shelfCardWidth}px)` }
                            : undefined,
                        },
                        visibleBooks.map((book) => h(BookCard, bookViewProps(book))),
                      ),
        ),
        appleBooksAvailable && appleOpen
          ? h(AppleBooksPicker, {
              t,
              base,
              onClose: () => setAppleOpen(false),
              onImported: (book, duplicate) => {
                setAppleOpen(false)
                setNotice({
                  kind: 'ok',
                  text: duplicate ? t('appleAlreadyImported') : t('appleImported', { title: book.title }),
                })
                setReload((value) => value + 1)
              },
            })
          : null,
        settingsOpen
          ? h(ShelfSettingsDialog, {
              t,
              base,
              onClose: () => setSettingsOpen(false),
              shelfTheme, setShelfTheme, readerTheme, setReaderTheme,
              defaults: effectiveDefaults,
              onDefaultsChange: updateDefaultSettings,
              workspaces: props.workspaces,
              discussionWorkspace: presetWorkspace ? presetWorkspace.workspaceId : '',
              onDiscussionWorkspaceChange: updateDiscussionWorkspace,
              appleBooksAvailable,
              appleBooksEnabled,
              onAppleBooksEnabledChange: updateAppleBooksEnabled,
              initialTab: settingsInitialTab,
            })
          : null,
        renameState !== null
          ? h(BookRenameDialog, {
              t,
              book: renameState.book,
              field: renameState.field,
              saving: renameSaving,
              error: renameError,
              onClose: closeRename,
              onSave: saveRename,
            })
          : null,
        linkOpen
          ? h(LinkImportDialog, {
              t,
              base,
              onClose: () => setLinkOpen(false),
              onChanged: () => setReload((value) => value + 1),
            })
          : null,
        tagTarget !== null
          ? h(BookTagsDialog, {
              t,
              book: tagTarget,
              tags: tagDefinitions,
              saving: tagSaving,
              error: tagError,
              onClose: closeBookTags,
              onSave: saveBookTags,
              onCreateTag: createTag,
            })
          : null,
        audioBook !== null
          ? h(AudiobookDialog, {
              t,
              base,
              book: audioBook,
              onClose: () => setAudioBook(null),
              onOpenSettings: () => {
                setAudioBook(null)
                setSettingsInitialTab('speech')
                setSettingsOpen(true)
              },
            })
          : null,
        finishPrompt !== null
          ? h(FinishBookDialog, {
              t,
              book: finishPrompt,
              saving: finishSaving,
              error: finishError,
              onConfirm: confirmFinished,
              onDismiss: dismissFinishPrompt,
            })
          : null,
        tagsOpen
          ? h(TagManagerDialog, {
              t,
              tags: tagDefinitions,
              books: Array.isArray(books) ? books : [],
              onClose: () => setTagsOpen(false),
              onCreate: createTag,
              onRename: renameTag,
              onDelete: deleteTag,
            })
          : null,
        guideOpen
          ? h(FeatureGuideDialog, {
              t,
              triggerRef: guideTriggerRef,
              onClose: () => setGuideOpen(false),
            })
          : null,
      )
    }

    class BookshelfBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
      }

      static getDerivedStateFromError(error) {
        return { error }
      }

      componentDidCatch(error) {
        console.error('bookshelf: render failed', error)
      }

      render() {
        if (this.state.error !== null) {
          return h(
            'div',
            { className: 'bs-root' },
            h('style', { key: 'style' }, CSS),
            h(
              'div',
              { className: 'bs-center' },
              h('div', { className: 'bs-empty-icon' }, h(AlertIcon)),
              h('h2', { className: 'bs-empty-title' }, this.props.t('crashTitle')),
              h('p', { className: 'bs-empty-text' }, String(this.state.error && this.state.error.message ? this.state.error.message : this.state.error)),
            ),
          )
        }
        return this.props.children
      }
    }

    function BookshelfPanel(props) {
      const workspaces = typeof props.useWorkspaces === 'function' ? props.useWorkspaces(state => state.items) : []
      return h(BookshelfBoundary, { t: props.t }, h(Bookshelf, { t: props.t, viewState: props.viewState, discussion: props.discussion, workspaces }))
    }

    // ----- [ui:plugins-config] -----
    // DSH's Plugins page gives a bundle row its own configuration page through
    // the `plugins.row.config` keyed slot (ui-plugin-manager README, "Configuration
    // pages"); this is the deep local-speech editor for the `ui-bookshelf` row.
    // It shares assets/lib/tts-local-form.mjs with the shelf settings dialog and
    // writes the same /bookshelf/api/tts/settings document, so the two UIs cannot
    // drift and the Host needs no second storage (plan §2.3 rule 1). The page
    // renders in the Plugins page React tree, outside .bs-root, so it carries its
    // own <style> built only from --dsw-* tokens (plan §2.3 rule 10).

    // `<package name>#<row id>`, matching package.json and cordis.patch.yml. A
    // rename on either side silently removes the Configure control, so both names
    // are spelled here exactly once.
    const PLUGIN_ROW_CONFIG_KEY = 'dsh-bookberth#ui-bookshelf'

    // Example start commands for the built-in presets, taken from each project's
    // current documentation. They are display-only and never executed: the plugin
    // does not manage engine processes (plan §2.7). A custom endpoint shows none.
    const LOCAL_START_COMMANDS = Object.freeze({
      'kokoro-fastapi': 'docker run --rm -p 8880:8880 ghcr.io/remsky/kokoro-fastapi-cpu:latest',
      'vllm-omni-qwen3': 'vllm serve Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice --deploy-config vllm_omni/deploy/qwen3_tts.yaml --omni --port 8091 --trust-remote-code',
      'vllm-omni-qwen3-base': 'vllm serve Qwen/Qwen3-TTS-12Hz-1.7B-Base --deploy-config vllm_omni/deploy/qwen3_tts.yaml --omni --port 8091 --trust-remote-code --allowed-local-media-path /path/to/voices',
      'xinference-cosyvoice2': 'xinference-local --host 127.0.0.1 --port 9997\nxinference launch --model-name CosyVoice2-0.5B --model-uid cosyvoice2-0.5b --model-type audio',
    })

    // Page style: everything this page adds uses the bs-cfg- prefix; the shared
    // LocalTtsFields markup keeps its bs-* classes and is styled through the
    // .bs-cfg scope, so the shelf stylesheet is not needed on the Plugins page.
    const CONFIG_PAGE_CSS = `
.bs-cfg{box-sizing:border-box;display:flex;flex-direction:column;gap:14px;width:100%;min-width:0;max-width:100%;color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.5}
.bs-cfg *,.bs-cfg *::before,.bs-cfg *::after{box-sizing:border-box}
.bs-cfg-head{display:flex;flex-direction:column;gap:3px;min-width:0}
.bs-cfg-title{margin:0;font-size:14px;line-height:1.4;font-weight:600}
.bs-cfg-subtitle{margin:0;font-size:12.5px;line-height:1.4;font-weight:600}
.bs-cfg-hint{margin:0;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.bs-cfg-error{margin:0;font-size:12px;line-height:1.6;color:var(--dsw-alias-state-error-primary);overflow-wrap:anywhere}
.bs-cfg-notice{margin:0;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.bs-cfg-section{display:flex;flex-direction:column;gap:9px;min-width:0;margin:0;padding:11px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}
.bs-cfg-field{display:flex;flex-direction:column;gap:5px;min-width:0;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.bs-cfg-input,.bs-cfg-select{box-sizing:border-box;width:100%;min-width:0;padding:6px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.4}
.bs-cfg-input:focus-visible,.bs-cfg-select:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.bs-cfg-command{margin:0;max-width:100%;padding:9px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font-family:ui-monospace,'SFMono-Regular',Menlo,Consolas,monospace;font-size:12px;line-height:1.55;white-space:pre-wrap;overflow-wrap:anywhere;user-select:text}
.bs-cfg-command-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;min-width:0}
.bs-cfg-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;min-width:0;padding-top:2px}
.bs-cfg-button{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-width:0;padding:6px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12.5px;line-height:1.4;cursor:pointer;white-space:nowrap}
.bs-cfg-button:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}
.bs-cfg-button:disabled{opacity:.55;cursor:default}
.bs-cfg-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.bs-cfg-button-primary{background:var(--dsw-alias-brand-primary);border-color:transparent;color:var(--dsw-alias-label-primary-foreground)}
.bs-cfg-button-primary:hover:not(:disabled){background:var(--dsw-alias-brand-primary);filter:brightness(1.07)}
.bs-cfg-summary{display:inline-block;max-width:100%;font:inherit;font-size:12.5px;line-height:1.5;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.bs-cfg .bs-settings-hint{margin:0;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.bs-cfg .bs-tts-field{display:flex;flex-direction:column;gap:5px;min-width:0;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-secondary)}
.bs-cfg .bs-tts-input,.bs-cfg .bs-tts-select{box-sizing:border-box;width:100%;min-width:0;padding:6px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);font:inherit;font-size:13px;line-height:1.4}
.bs-cfg .bs-tts-input:focus-visible,.bs-cfg .bs-tts-select:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.bs-cfg .bs-local-voice{display:flex;flex-wrap:wrap;gap:8px;min-width:0}
.bs-cfg .bs-local-voice .bs-tts-input{flex:1 1 180px;width:auto}
.bs-cfg .bs-local-voice .bs-button{flex:0 0 auto}
.bs-cfg .bs-local-status{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;min-width:0;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);font-size:12px;line-height:1.5}
.bs-cfg .bs-local-status>p{flex:1 1 100%;margin:0}
.bs-cfg .bs-local-status-label{font-weight:600}
.bs-cfg .bs-local-status-time,.bs-cfg .bs-local-status-checking{color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere}
.bs-cfg .bs-local-status-unreachable .bs-local-status-label,.bs-cfg .bs-local-status-unavailable .bs-local-status-label{color:var(--dsw-alias-state-error-primary)}
.bs-cfg .bs-button{box-sizing:border-box;padding:6px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;line-height:1.4;cursor:pointer;white-space:nowrap}
.bs-cfg .bs-button:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}
.bs-cfg .bs-button:disabled{opacity:.55;cursor:default}
.bs-cfg .bs-button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
@media (max-width:480px){.bs-cfg .bs-local-voice{flex-direction:column;align-items:stretch}.bs-cfg .bs-local-voice .bs-tts-input{flex:0 0 auto;width:100%}}
`

    // The Plugins page renders `view: 'summary'` as the row's one-liner and
    // `view: 'page'` as the form with its own save control. `props.form` is the
    // Host-owned Cordis form and is intentionally unused: the settings live in
    // tts.json behind /bookshelf/api/tts/*, not in the plugin Config (plan §2.5).
    function LocalSpeechConfigPage(props) {
      const t = props.t
      const summaryView = props.view === 'summary'
      const [offline, setOffline] = useState(null)
      const base = useMemo(() => transportBase(), [])
      const lib = useClientLib(base, 'tts-local-form')
      const localClient = useMemo(
        () => (lib === null
          ? null
          : lib.createLocalFormClient({ request: (path, options) => requestJson(base, path, options) })),
        [base, lib],
      )
      const [stored, setStored] = useState(null)
      const [draft, setDraft] = useState(null)
      const [capabilities, setCapabilities] = useState(null)
      const [status, setStatus] = useState(null)
      const [loading, setLoading] = useState(false)
      const [loadError, setLoadError] = useState('')
      const [reload, setReload] = useState(0)
      const [saving, setSaving] = useState(false)
      const [notice, setNotice] = useState('')
      const [error, setError] = useState('')
      const [copyState, setCopyState] = useState('')

      // Both views read the stored form, and opening forces a probe: "the engine
      // is not running" is the most common local failure, so the status line must
      // not be minutes old when the page appears (plan §2.3 rule 2). A failed
      // first load keeps the page reachable through Retry.
      useEffect(() => {
        if (localClient === null) return undefined
        let cancelled = false
        setLoading(true)
        setLoadError('')
        localClient.load({ probe: true })
          .then((result) => {
            if (cancelled) return
            setOffline(result.capabilities)
            setStored(result.form)
            setDraft(result.form)
            setCapabilities(localCapabilitiesOf(result.capabilities))
            setStatus(result.status)
          })
          .catch((failure) => {
            if (!cancelled) setLoadError(t('localConfigLoadFailed', { message: localFailureText(t, lib, failure) }))
          })
          .finally(() => {
            if (!cancelled) setLoading(false)
          })
        return () => { cancelled = true }
      }, [localClient, reload])

      const clearMessages = () => {
        setError('')
        setNotice('')
        setCopyState('')
      }
      const changeDraft = (next) => {
        setDraft(next)
        clearMessages()
      }
      const updateField = (field, value) => {
        setDraft((current) => (current === null ? current : { ...current, [field]: value }))
        clearMessages()
      }
      // "Cancel" is a local reset, not a second request: the form model has
      // already loaded the stored values, so dropping the staged edits restores
      // exactly what the Host holds.
      const cancelDraft = () => {
        if (stored === null) return
        setDraft(stored)
        clearMessages()
      }
      const saveDraft = async () => {
        if (draft === null || localClient === null || saving) return
        setSaving(true)
        setError('')
        setNotice('')
        try {
          const saved = await localClient.save(draft, stored)
          setStored(saved.form)
          setDraft(saved.form)
          setNotice(t('localSaved'))
          // The PUT stores the fields; only a probe turns the status line ready,
          // so refresh it now instead of waiting for the next page open.
          try {
            const refreshed = await localClient.load({ probe: true })
            setCapabilities(localCapabilitiesOf(refreshed.capabilities))
            setStatus(refreshed.status)
          } catch {
            // The save is stored; a failed status refresh proves nothing about the engine.
          }
        } catch (failure) {
          setError(failure && failure.code === 'invalid' && failure.errors
            ? localFormErrorText(t, lib, failure.errors)
            : localFailureText(t, lib, failure))
        } finally {
          setSaving(false)
        }
      }
      const copyCommand = async (text) => {
        const write = (module) => module.writeClipboard(text)
        let copied = false
        try {
          const cached = clientLib('clipboard')
          copied = cached !== null ? await write(cached) : await loadClientLib(base, 'clipboard').then(write)
        } catch {
          copied = false
        }
        setCopyState(copied ? 'copied' : 'failed')
      }

      // `summary` is the row's one-liner: preset · voice · status, where the
      // status wording comes from the shared model instead of a local switch.
      if (summaryView) {
        if (lib === null) {
          return h('span', { className: 'bs-cfg-summary', 'data-kind': 'checking' }, t('localStatusChecking'))
        }
        if (stored === null) {
          const pending = loading || loadError === ''
          return h('span', {
            className: 'bs-cfg-summary',
            'data-kind': pending ? 'checking' : 'unreachable',
          }, pending ? t('localStatusChecking') : t('localStatusUnreachable'))
        }
        if (offline?.settings?.provider === 'moss') return h('span', {
          className: 'bs-cfg-summary', 'data-kind': 'ready',
        }, t('voiceMoss') + ' · ' + offline.settings.moss.voice)
        if (!stored.baseUrl && offline?.providers?.some(p => p.id === 'moss' && p.available)) {
          return h('span', { className: 'bs-cfg-summary' }, t('voiceMoss') + ' · ' + t('voiceAdvancedServer'))
        }
        const info = status === null ? lib.describeLocalStatus({ settings: stored }) : status
        const presetKey = lib.presetLabelKey(stored.preset) || 'localPresetCustom'
        const voice = stored.voice === '' ? '—' : stored.voice
        return h('span', { className: 'bs-cfg-summary', 'data-kind': info.kind },
          `${t(presetKey)} · ${voice} · ${t(info.labelKey)}`)
      }

      const command = draft === null ? '' : LOCAL_START_COMMANDS[draft.preset] || ''
      const content = [
        h('div', { key: 'head', className: 'bs-cfg-head' },
          h('h3', { className: 'bs-cfg-title' }, t('localConfigTitle')),
          h('p', { className: 'bs-cfg-hint' }, t('localSectionHint')),
        ),
      ]
      if (draft === null) {
        content.push(h('section', { key: 'load', className: 'bs-cfg-section' },
          h('p', { className: 'bs-cfg-hint', role: loadError === '' ? 'status' : 'alert' },
            loadError === '' ? t('localConfigLoading') : loadError),
          loadError === '' ? null : h('button', {
            type: 'button',
            className: 'bs-cfg-button',
            onClick: () => setReload((value) => value + 1),
          }, t('retry')),
        ))
      } else {
        // The same shared form component the shelf dialog renders; the deep page
        // only adds the two timeout fields and its own save controls.
        content.push(h(LocalTtsFields, {
          key: 'fields',
          t,
          lib,
          draft: { local: draft },
          onChange: (next) => changeDraft(next.local),
          capabilities,
          client: localClient,
          savedLocal: stored,
        }))
        const bounds = lib.LOCAL_TEXT_LIMITS.timeouts
        content.push(h('section', {
          key: 'timeouts',
          className: 'bs-cfg-section',
          'aria-label': t('localRequestTitle'),
        },
          h('h4', { className: 'bs-cfg-subtitle' }, t('localRequestTitle')),
          h('label', { className: 'bs-cfg-field' },
            h('span', null, t(lib.LOCAL_FIELD_LABELS.timeoutMs)),
            h('input', {
              type: 'number',
              className: 'bs-cfg-input',
              'aria-label': 'ttsLocalTimeout',
              min: bounds.timeoutMs.min,
              max: bounds.timeoutMs.max,
              step: 1000,
              value: draft.timeoutMs,
              onChange: (event) => updateField('timeoutMs', event.target.value),
            }),
          ),
          h('label', { className: 'bs-cfg-field' },
            h('span', null, t(lib.LOCAL_FIELD_LABELS.firstRequestTimeoutMs)),
            h('input', {
              type: 'number',
              className: 'bs-cfg-input',
              'aria-label': 'ttsLocalFirstRequestTimeout',
              min: bounds.firstRequestTimeoutMs.min,
              max: bounds.firstRequestTimeoutMs.max,
              step: 1000,
              value: draft.firstRequestTimeoutMs,
              onChange: (event) => updateField('firstRequestTimeoutMs', event.target.value),
            }),
          ),
          h('p', { className: 'bs-cfg-hint' }, t('localTimeoutHint')),
        ))
        if (command !== '') {
          content.push(h('section', {
            key: 'command',
            className: 'bs-cfg-section',
            'aria-label': t('localStartCommandTitle'),
          },
            h('h4', { className: 'bs-cfg-subtitle' }, t('localStartCommandTitle')),
            h('pre', { className: 'bs-cfg-command', 'aria-label': 'ttsLocalStartCommand' }, command),
            h('div', { className: 'bs-cfg-command-actions' },
              h('button', {
                type: 'button',
                className: 'bs-cfg-button',
                onClick: () => { void copyCommand(command) },
              }, t('localCopyCommand')),
              copyState === '' ? null : h('span', { className: 'bs-cfg-hint', role: 'status' },
                t(copyState === 'copied' ? 'localCopied' : 'localCopyFailed')),
            ),
            h('p', { className: 'bs-cfg-hint' }, t('localStartCommandHint')),
          ))
        }
        content.push(h('div', { key: 'actions', className: 'bs-cfg-actions' },
          h('button', {
            type: 'button',
            className: 'bs-cfg-button',
            disabled: saving,
            onClick: cancelDraft,
          }, t('localCancel')),
          h('button', {
            type: 'button',
            className: 'bs-cfg-button bs-cfg-button-primary',
            disabled: saving,
            onClick: () => { void saveDraft() },
          }, saving ? t('localSaving') : t('localSave')),
        ))
        if (error !== '') content.push(h('p', { key: 'error', className: 'bs-cfg-error', role: 'alert' }, error))
        if (notice !== '') content.push(h('p', { key: 'notice', className: 'bs-cfg-notice', role: 'status' }, notice))
      }
      return h('div', { className: 'bs-cfg', 'aria-busy': saving || loading ? 'true' : 'false' },
        h('style', { key: 'style' }, CONFIG_PAGE_CSS + MOSS_CSS),
        offline?.providers?.some(p => p.id === 'moss' && p.available) && h(MossPanel, {
          key: 'moss', base, t, standalone: true, provider: offline.providers.find(p => p.id === 'moss'),
          initialVoice: offline.settings.moss?.voice,
          onRefresh: async () => setOffline(await requestJson(base, '/tts/capabilities')),
        }),
        h('details', { className: 'bs-moss-advanced', open: Boolean(stored?.baseUrl) && offline?.settings?.provider !== 'moss' },
          h('summary', null, t('voiceAdvancedServer')), h('div', null, content)),
      )
    }

    // ===== [locales] =====
    // The shelf dictionary ships inline so the very first paint is translated
    // before any browser asset module arrives. Every other dictionary lives in
    // assets/locales/*.mjs; once those modules load, the loader swaps the
    // bootstrap registration for the merged full set (dictionary registration
    // bumps the locale revision, so already-rendered outlets re-render).
    //
    // Keep bootstrap keys out of the locale modules: the merge below is a plain
    // Object.assign over disjoint domains, and a duplicated key would let the
    // inline string win over the module string.
    const LOCALE_DOMAINS = ['import', 'apple-books', 'audiobook', 'speech', 'selection', 'reader', 'tags', 'settings', 'discussion', 'sidebar', 'guide']

    const bootstrapEn = {
      panel: 'Bookshelf',
      title: 'Bookshelf',
      subtitle: 'Import PDF and EPUB books and read them here.',
      bookCount: '{count} books',
      searchPlaceholder: 'Search title or author',
      clearSearch: 'Clear search',
      searchCount: '{shown} of {total} books',
      sortBy: 'Sort',
      sortAdded: 'Recently added',
      sortRead: 'Recently read',
      sortTitle: 'Title',
      sortAuthor: 'Author',
      layoutLabel: 'Shelf layout',
      layoutCover: 'Cover view',
      layoutList: 'List view',
      appleBooks: 'Apple Books',
      more: 'More',
      addLocalBooks: 'Add local books',
      noResults: 'No matching books',
      noResultsHint: 'Try a different title, author, or file name.',
      clearFilters: 'Clear search and sorting',
      import: 'Import books',
      loadFailed: 'Could not load the bookshelf: {message}',
      loadFailedTitle: 'The bookshelf is unavailable',
      loading: 'Loading bookshelf…',
      emptyTitle: 'Your bookshelf is empty',
      emptyHint: 'Import a PDF or EPUB file, or link a folder, to start reading.',
      dropHint: 'Drop to import',
      serviceHint: 'The local bookshelf service must be running. Reload the page if this keeps happening.',
      serviceUnreachable: 'The local bookshelf service is unreachable.',
      retry: 'Retry',
      delete: 'Delete',
      deleteBook: 'Delete {title}',
      openBook: 'Read {title}',
      deleteTitle: 'Delete this book?',
      deleteBody: '“{title}” will be removed from the bookshelf. The linked original file is not deleted.',
      confirmDelete: 'Remove from shelf',
      deleting: 'Removing…',
      deleted: 'Removed from the bookshelf.',
      deleteFailed: 'Could not delete the book: {message}',
      cancel: 'Cancel',
      dismiss: 'Dismiss',
      untitled: 'Untitled',
      unknownAuthor: 'Unknown author',
      unnamedAuthor: 'Unnamed author',
      bookmarksAnnotationsTab: 'Bookmarks & annotations',
      back: 'Back to bookshelf',
      readingProgress: 'Reading progress',
      finishedReading: 'Finished',
      statusLabel: 'Status',
      statusAuto: 'Auto',
      statusUnread: 'Unread',
      statusReading: 'Reading',
      statusFinished: 'Finished',
      finishPromptTitle: 'Mark as finished?',
      finishPromptBody: 'You reached the last page of “{title}”. Mark this book as finished?',
      finishPromptConfirm: 'Mark as finished',
      finishPromptDismiss: 'Not now',
      markedFinished: 'Marked as finished.',
      finishPromptSaveFailed: 'Could not mark the book as finished: {message}',
      categories: 'Categories',
      categoryAll: 'All',
      emptyCategoryTitle: 'No books here yet',
      emptyCategoryHint: 'Assign this category to a book, or pick another one.',
      showAllBooks: 'Show all books',
      crashTitle: 'The bookshelf hit an error',
    }

    const bootstrapZh = {
      panel: '书架',
      title: '书架',
      subtitle: '导入 PDF 和 EPUB 书籍，在这里阅读。',
      bookCount: '共 {count} 本',
      searchPlaceholder: '搜索书名或作者',
      clearSearch: '清除搜索',
      searchCount: '显示 {shown} / {total} 本',
      sortBy: '排序',
      sortAdded: '最近添加',
      sortRead: '最近阅读',
      sortTitle: '书名',
      sortAuthor: '作者',
      layoutLabel: '书架排列',
      layoutCover: '封面',
      layoutList: '列表',
      appleBooks: 'Apple Books',
      more: '更多',
      addLocalBooks: '添加本地书籍',
      noResults: '没有找到匹配的书',
      noResultsHint: '换一个书名、作者或文件名试试。',
      clearFilters: '清除搜索和排序',
      import: '导入书籍',
      loadFailed: '无法载入书架：{message}',
      loadFailedTitle: '书架暂时不可用',
      loading: '正在载入书架…',
      emptyTitle: '书架还是空的',
      emptyHint: '导入一本 PDF 或 EPUB，或软链接一个文件夹，开始阅读。',
      dropHint: '松开即可导入',
      serviceHint: '请确认本地书架服务正在运行。如果一直如此，请刷新页面。',
      serviceUnreachable: '无法连接本地书架服务。',
      retry: '重试',
      delete: '删除',
      deleteBook: '删除《{title}》',
      openBook: '阅读《{title}》',
      deleteTitle: '删除这本书？',
      deleteBody: '《{title}》将从书架移除，链接的原始文件不会被删除。',
      confirmDelete: '从书架移除',
      deleting: '正在移除…',
      deleted: '已从书架移除。',
      deleteFailed: '删除失败：{message}',
      cancel: '取消',
      dismiss: '关闭',
      untitled: '无标题',
      unknownAuthor: '未知作者',
      unnamedAuthor: '未命名作者',
      bookmarksAnnotationsTab: '书签与标注',
      back: '返回书架',
      readingProgress: '阅读进度',
      finishedReading: '已读完',
      statusLabel: '状态',
      statusAuto: '跟随进度',
      statusUnread: '未读',
      statusReading: '正在阅读',
      statusFinished: '已读完',
      finishPromptTitle: '标记为已读完？',
      finishPromptBody: '《{title}》已经读到最后一页，要标记为已读完吗？',
      finishPromptConfirm: '标记为已读完',
      finishPromptDismiss: '暂不标记',
      markedFinished: '已标记为已读完。',
      finishPromptSaveFailed: '标记失败：{message}',
      categories: '分类',
      categoryAll: '全部',
      emptyCategoryTitle: '这个分类下还没有书',
      emptyCategoryHint: '给一本书打上这个分类，或者换一个分类看看。',
      showAllBooks: '显示全部书籍',
      crashTitle: '书架出现了一个错误',
    }

    let localeDictionariesPromise = null

    function loadLocaleDictionaries(base) {
      if (localeDictionariesPromise === null) {
        localeDictionariesPromise = Promise.all(
          LOCALE_DOMAINS.map((domain) => import(absoluteServiceUrl(base, `${ASSET_ROOT}/locales/${domain}.mjs?v=${ASSET_VERSION}`))),
        )
          .then((modules) => {
            const en = { ...bootstrapEn }
            const zh = { ...bootstrapZh }
            for (const module of modules) {
              Object.assign(en, module.en)
              Object.assign(zh, module.zh)
            }
            return { en, zh }
          })
          .catch((error) => {
            localeDictionariesPromise = null
            throw error
          })
      }
      return localeDictionariesPromise
    }

    // ===== [apply] =====
    // Plugin definition: register dictionaries, then mount the shelf panel and
    // the right-sidebar surface.

    return {
      inject: ['slots', 'locale', 'remote', 'remote.commands', 'remote.session', 'uiWorkspace', 'layout', 'sidebarRight', 'sidebarRightTabs', 'uiConversation'],
      apply(ctx) {
        // Register the inline shelf dictionary synchronously for the first paint;
        // register() rejects a second dictionary for the same namespace+locale, so
        // the swap below releases the bootstrap registration before installing the
        // merged set from assets/locales. A failed module load keeps the bootstrap
        // dictionary: the shelf still works and the next apply retries.
        ctx.effect(() => {
          let release = ctx.locale.register(NS, { en: bootstrapEn, zh: bootstrapZh })
          let disposed = false
          void loadLocaleDictionaries(transportBase())
            .then((dictionaries) => {
              if (disposed) return
              release()
              release = ctx.locale.register(NS, dictionaries)
            })
            .catch((failure) => {
              console.error('bookshelf: locale dictionaries failed', failure)
            })
          return () => {
            disposed = true
            release()
          }
        }, 'bookshelf: dictionaries')
        const t = ctx.locale.bind(NS)
        const viewState = { openBookId: null, query: '', sortMode: 'added', category: 'all', layout: readStoredLayout(), scrollTop: 0 }
        let bridge = null, bridgePromise = null, operationPromise = null, disposed = false
        const listeners = new Set()
        const notify = () => { for (const listener of listeners) listener() }
        const discussion = {
          get bridge() { return bridge },
          get running() { return Boolean(operationPromise || bridge?.running) },
          subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
          load() {
            if (!bridgePromise) {
              // The nonce defeats a stale browser/desktop asset cache for this
              // small bridge module; client.js itself is reloaded with the page.
              bridgePromise = import(absoluteServiceUrl(transportBase(), `${ASSET_ROOT}/discussion.mjs?v=${ASSET_VERSION}&n=${Date.now().toString(36)}`)).then(module => {
                if (module.DISCUSSION_BRIDGE_VERSION !== DISCUSSION_BRIDGE_VERSION) throw new Error(t('discussionStale'))
                let storage
                try { storage = sessionStorage } catch { /* In-memory retries remain available. */ }
                bridge = module.createDiscussionBridge({ remote: ctx.remote, uiWorkspace: ctx.uiWorkspace, layout: ctx.layout, storage,
                  onPrepared: ({ sessionId, snapshotId, file }) => {
                    // The shell reads its persisted draft before first paint, so
                    // this is the reliable way to place the editable prompt and
                    // @file chip in the composer of the still-blank session.
                    try {
                      if (!file || typeof file.mention !== 'string' || !file.mention) return
                      const prefix = t('discussionPromptPrefix')
                      const mention = file.mention
                      const text = `${prefix}${mention}\n\n`
                      const key = `dsh.conversation.${sessionId}`
                      let stored = {}
                      try { stored = JSON.parse(localStorage.getItem(key) || '{}') } catch {}
                      if (!stored || typeof stored !== 'object' || Array.isArray(stored)) stored = {}
                      const draft = { text, references: [{ source: 'reference', ref: mention,
                        offset: prefix.length, length: mention.length, label: file.label || 'Books page',
                        appearance: 'file', clipboardText: mention }] }
                      localStorage.setItem(key, JSON.stringify({ ...stored, draft }))
                    } catch { /* The composer-dock seed remains available. */ }
                  },
                  onOpened: (sessionId, snapshotId) => {
                    // The blank conversation header hides its utilities, so open
                    // Books from here as a fallback to the composer-dock opener.
                    // `params.auto` marks this as the plugin's own open so the tab
                    // body does not mistake it for the user opening the page.
                    const key = ['bookshelf', 'opened', sessionId, snapshotId].join('.')
                    let attempts = 0
                    const tick = () => {
                      if (attempts++ > 60) return
                      if (ctx.sidebarRight?.mounted?.getSnapshot() !== sessionId) { requestAnimationFrame(tick); return }
                      try {
                        if (localStorage.getItem(key) !== '1') { ctx.sidebarRight.openTab(BOOKS_TAB_KIND, { params: { auto: true } }); localStorage.setItem(key, '1') }
                      } catch { /* The composer dock may still open it, or the guide remains. */ }
                    }
                    requestAnimationFrame(tick)
                  } })
                if (disposed) bridge.dispose()
                notify()
                return bridge
              }).catch(error => { bridgePromise = null; throw error })
            }
            return bridgePromise
          },
          start(input) {
            // This coordinator outlives Reader/Dialog components, including when
            // the user closes the chooser while native creation is in flight.
            if (operationPromise) return operationPromise
            if (!bridge) return Promise.reject(new Error(t('discussionUnavailable')))
            operationPromise = bridge.start(input).finally(() => { operationPromise = null; notify() })
            notify()
            return operationPromise
          },
          discard() { bridge?.discard(); notify() },
        }
        ctx.effect(() => {
          void discussion.load().catch(() => {})
          return () => { disposed = true; bridge?.dispose(); listeners.clear() }
        }, 'bookshelf: discussion bridge')
        const SIDEBAR_DRAFT_PREFIX = ['bookshelf', 'draft', 'v1'].join('.')
        const sidebarOpenKey = (sessionId, snapshotId) => ['bookshelf', 'opened', sessionId, snapshotId].join('.')
        // Manual opens are sticky: the next open overwrites navigation.params, so
        // "the user opened this page themselves" must live in localStorage to keep
        // the header button available across renders of the conversation.
        const sidebarManualKey = (sessionId, snapshotId) => ['bookshelf', 'manual', sessionId, snapshotId].join('.')
        // One mount registry per apply(): the header button renders only while a tab
        // body is mounted for that conversation and snapshot. The tab kind is not
        // keepMounted, so closing the tab or collapsing the sidebar unmounts the
        // body and retracts the signal here (no `openTabs` dependency needed).
        const paneMounts = new Set()
        const paneMountListeners = new Set()
        const paneMounted = (sessionId, snapshotId) => {
          for (const mount of paneMounts) if (mount.sessionId === sessionId && mount.snapshotId === snapshotId) return true
          return false
        }
        const subscribePaneMounts = (listener) => { paneMountListeners.add(listener); return () => paneMountListeners.delete(listener) }
        const publishPaneMount = (sessionId, snapshotId) => {
          const mount = { sessionId, snapshotId }
          paneMounts.add(mount)
          for (const listener of paneMountListeners) listener()
          return () => { if (paneMounts.delete(mount)) for (const listener of paneMountListeners) listener() }
        }
        const openShelfFromSidebar = (bookId) => {
          if (bookId) sessionStorage.setItem(['bookshelf', 'open', 'v1'].join('.'), JSON.stringify({ bookId }))
          ctx.layout.selectPanel('bookshelf')
        }

        function SidebarStatic(props) {
          const snapshot = props.useProjection(SIDEBAR_PROJECTION_KEY)
          // DSH throws when the tab is not committed to a layout, so this is read
          // once at the top level and never inside a branch or a try/catch. The
          // navigation params tell this body whether the open that mounted it came
          // from the plugin itself (`params.auto`).
          const tabInfo = props.useTabInfo?.()
          const tab = tabInfo?.tab
          const visible = tab?.visible === true
          const manualOpen = tab?.navigation?.revision > 0 && tab.navigation.params?.auto !== true
          const base = useMemo(() => transportBase(), [])
          const [library, setLibrary] = useState(null)
          const [loading, setLoading] = useState(false)
          const [error, setError] = useState('')
          const request = useRef(null)
          const input = props.useInput?.(state => state)
          const currentDraft = typeof input?.draft === 'string' ? input.draft : ''
          useEffect(() => () => request.current?.abort(), [])
          async function choose() {
            request.current?.abort()
            const controller = new AbortController()
            request.current = controller
            setLoading(true)
            setError('')
            try {
              const payload = await requestJson(base, '/books')
              if (!payload || !Array.isArray(payload.books)) throw new Error(t('sidebarFailed'))
              if (!controller.signal.aborted) setLibrary(payload.books.filter(book => book.format === 'epub'))
            } catch (failure) {
              if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message || t('sidebarFailed') : t('sidebarFailed'))
            } finally {
              if (!controller.signal.aborted) setLoading(false)
            }
          }
          function navigate(bookId) {
            try { openShelfFromSidebar(bookId) }
            catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)) }
          }
          const saved = snapshot?.version === 1 && typeof snapshot.text === 'string' ? snapshot : null
          const manualKey = saved && typeof props.sessionId === 'string' ? sidebarManualKey(props.sessionId, saved.snapshotId) : ''
          useEffect(() => {
            if (!manualKey || !visible) return
            // Restored tabs have revision zero and no navigation params.
            if (manualOpen) { try { localStorage.setItem(manualKey, '1') } catch {} }
            return publishPaneMount(props.sessionId, saved.snapshotId)
          }, [manualKey, visible, manualOpen])
          useEffect(() => {
            if (!saved || !props.inputActions || typeof props.sessionId !== 'string') return
            const key = `${SIDEBAR_DRAFT_PREFIX}.${props.sessionId}`
            let seed
            try { seed = JSON.parse(sessionStorage.getItem(key) || 'null') } catch {}
            if (!seed || typeof seed.mention !== 'string' || seed.mention === '') return
            const consume = () => { try { sessionStorage.removeItem(key) } catch {} }
            if (currentDraft.includes(seed.mention) || currentDraft.trim() !== '') { consume(); return }
            const mention = seed.mention
            const prefix = t('discussionPromptPrefix')
            const text = `${prefix}${mention}\n\n`
            const reference = { source: 'reference', ref: mention, label: seed.label || 'Books page',
              appearance: 'file', clipboardText: mention, offset: prefix.length, length: mention.length }
            try { props.inputActions.setDraft({ text, references: [reference] }); consume() } catch { /* Keep the seed for the dock fallback. */ }
          }, [saved?.snapshotId, props.sessionId, props.inputActions, currentDraft])
          return h(DiscussionPage, { key: saved?.snapshotId || 'empty', t, saved, navigate, choose, library, loading, error })
        }

        function SidebarHeader(props) {
          const snapshot = props.useProjection(SIDEBAR_PROJECTION_KEY)
          const [error, setError] = useState('')
          const [, refresh] = useState(0)
          useEffect(() => subscribePaneMounts(() => refresh(value => value + 1)), [])
          const saved = snapshot?.snapshotId ? snapshot : null
          const key = sidebarOpenKey(props.sessionId, saved?.snapshotId)
          const manualKey = saved && typeof props.sessionId === 'string' ? sidebarManualKey(props.sessionId, saved.snapshotId) : ''
          let manual = false
          if (manualKey) { try { manual = localStorage.getItem(manualKey) === '1' } catch {} }
          function reveal(auto = false) {
            if (ctx.sidebarRight.mounted.getSnapshot() !== props.sessionId) return false
            // The plugin's own opens are tagged so the tab body does not record
            // them as manual; a click on this button is a user action.
            ctx.sidebarRight.openTab(BOOKS_TAB_KIND, auto ? { params: { auto: true } } : {})
            try { localStorage.setItem(key, '1') } catch {}
            setError('')
            return true
          }
          useEffect(() => {
            if (!saved) return
            try { if (localStorage.getItem(key) === '1') return } catch {}
            let frame, attempts = 0, disposed = false
            const tryOpen = () => {
              if (disposed || ctx.sidebarRight.mounted.getSnapshot() !== props.sessionId) return
              frame = requestAnimationFrame(() => {
                if (disposed) return
                try { if (localStorage.getItem(key) === '1') return; reveal(true) }
                catch { if (++attempts < 3) tryOpen(); else setError(t('sidebarAutoFailed')) }
              })
            }
            const unsubscribe = ctx.sidebarRight.mounted.subscribe(tryOpen)
            tryOpen()
            return () => { disposed = true; cancelAnimationFrame(frame); unsubscribe() }
          }, [props.sessionId, saved?.snapshotId])
          // The button is a shortcut back to a page the user already opened
          // manually; an automatic open, a different conversation, a different
          // snapshot, or a closed tab must not surface it.
          if (!saved || !manual || !paneMounted(props.sessionId, saved.snapshotId)) return null
          return h('button', { type: 'button', title: error || t('sidebarOpen'), 'aria-label': error ? t('sidebarRetry') : t('sidebarOpen'),
            style: { boxSizing: 'border-box', display: 'inline-flex', alignItems: 'center', gap: 5, height: 28, padding: '0 9px',
              border: '1px solid var(--dsw-alias-border-l1)', borderRadius: 8, background: 'var(--dsw-alias-bg-layer-1)',
              color: 'var(--dsw-alias-label-primary)', font: 'inherit', fontSize: 12, lineHeight: 1, cursor: 'pointer' },
            onClick: () => { try { reveal() } catch { setError(t('sidebarAutoFailed')) } } },
            error ? t('sidebarRetry') : t('sidebarOpen'))
        }

        function SidebarComposerSeed(props) {
          const sessionId = props.sessionId
          const inputActions = props.inputActions
          const snapshot = props.useProjection(SIDEBAR_PROJECTION_KEY)
          const input = props.useInput?.(state => state)
          const currentDraft = typeof input?.draft === 'string' ? input.draft : ''
          const [error, setError] = useState('')
          const seeded = useRef('')
          const seedKey = `${SIDEBAR_DRAFT_PREFIX}.${sessionId}`
          useEffect(() => {
            if (typeof sessionId !== 'string' || !inputActions || seeded.current === sessionId) return
            let seed
            try { seed = JSON.parse(sessionStorage.getItem(seedKey) || 'null') } catch {}
            if (!seed || typeof seed.mention !== 'string' || seed.mention === '') return
            if (currentDraft.includes(seed.mention)) { seeded.current = sessionId; try { sessionStorage.removeItem(seedKey) } catch {} return }
            if (currentDraft.trim() !== '') return
            seeded.current = sessionId
            try { sessionStorage.removeItem(seedKey) } catch {}
            const mention = seed.mention
            const prefix = t('discussionPromptPrefix')
            const text = `${prefix}${mention}\n\n`
            const reference = { source: 'reference', ref: mention, label: seed.label || 'Books page',
              appearance: 'file', clipboardText: mention, offset: prefix.length, length: mention.length }
            try { inputActions.setDraft({ text, references: [reference] }) }
            catch (failure) {
              try { inputActions.setDraft(text) }
              catch { setError(failure instanceof Error ? failure.message : String(failure)) }
            }
          }, [sessionId, inputActions, seedKey, currentDraft])
          useEffect(() => {
            if (!snapshot?.snapshotId || typeof sessionId !== 'string') return
            const key = sidebarOpenKey(sessionId, snapshot.snapshotId)
            try { if (localStorage.getItem(key) === '1') return } catch {}
            let frame, attempts = 0, disposed = false
            const tryOpen = () => {
              if (disposed || ctx.sidebarRight.mounted.getSnapshot() !== sessionId) return
              frame = requestAnimationFrame(() => {
                if (disposed) return
                try { if (localStorage.getItem(key) === '1') return; ctx.sidebarRight.openTab(BOOKS_TAB_KIND, { params: { auto: true } }); localStorage.setItem(key, '1') }
                catch { if (++attempts < 3) tryOpen() }
              })
            }
            const unsubscribe = ctx.sidebarRight.mounted.subscribe(tryOpen)
            tryOpen()
            return () => { disposed = true; cancelAnimationFrame(frame); unsubscribe() }
          }, [sessionId, snapshot?.snapshotId])
          if (error === '') return null
          return h('div', { role: 'alert', style: { padding: '4px 2px', fontSize: 12, color: 'var(--dsw-alias-state-error-primary)' } }, t('sidebarSeedFailed'))
        }

        function quietSidebarCommandDefinition() {
          return {
            kind: 'bookshelf-sidebar-command', target: 'chat',
            match: {
              'command/run': event => event.data?.name === 'bookshelf-snapshot' && typeof event.data.commandId === 'string'
                ? { id: event.data.commandId, role: 'start', exclusive: true } : null,
              'command/done': event => {
                if (typeof event.data?.commandId !== 'string' || typeof event.data.text !== 'string') return null
                try {
                  const value = JSON.parse(event.data.text)
                  return ((event.data.kind === 'success' && value.marker === 'bookshelf-page-snapshot-v1' && value.snapshot?.snapshotId)
                    || (event.data.kind === 'error' && value.marker === 'bookshelf-page-snapshot-error-v1' && typeof value.message === 'string'))
                    ? { id: event.data.commandId, role: 'update', exclusive: true } : null
                } catch { return null }
              },
            },
            start: () => ({}), update: context => context.state ?? {}, buildViewNode: () => null,
          }
        }

        if (ctx.sidebarRightTabs && ctx.sidebarRight && ctx.uiConversation) ctx.effect(() => {
          const releaseType = ctx.sidebarRightTabs.register({
            id: SIDEBAR_TAB_ID, kind: BOOKS_TAB_KIND, title: () => t('sidebarTitle'),
            guide: [{ id: SIDEBAR_TAB_ID, order: 35, title: () => t('sidebarTitle'), description: () => t('sidebarGuidance'), icon: BookIcon }],
          })
          const releaseBody = ctx.slots.inject('sidebar.right.pane.tab', () =>
            ctx.slots.register({ name: 'sidebar.right.pane.tab', key: SIDEBAR_TAB_ID }, SidebarStatic))
          const releaseHeader = ctx.slots.inject('conversation.session.header.utilities', () =>
            ctx.slots.register({ name: 'conversation.session.header.utilities', id: SIDEBAR_TAB_ID + '/snapshot', order: 30 }, SidebarHeader))
          const releaseComposer = ctx.slots.inject('conversation.composer.dock', () =>
            ctx.slots.register({ name: 'conversation.composer.dock', id: SIDEBAR_TAB_ID + '/seed', order: 5 }, SidebarComposerSeed))
          const releaseQuiet = ctx.uiConversation.events.register(quietSidebarCommandDefinition())
          return () => { releaseQuiet(); releaseComposer(); releaseHeader(); releaseBody(); releaseType() }
        }, 'bookshelf: right sidebar')

        const Panel = (props) => h(BookshelfPanel, { ...props, viewState, discussion })
        ctx.slots.inject('main', () =>
          ctx.slots.register(
            {
              name: 'main',
              key: PANEL_ID,
              locale: NS,
            },
            Panel,
          ),
        )
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: PANEL_ID,
              order: 5,
              locale: NS,
              label: () => t('panel'),
            },
            ShelfIcon,
          ),
        )
        // The Plugins page row configuration: the key is `<package name>#<row id>`
        // exactly as package.json and cordis.patch.yml declare them. The entry
        // exists while this bundle's browser half runs; `ctx.slots.inject` waits
        // for the Plugins page to declare the slot and releases the registration
        // when the bundle switches off. A Host whose slot set lacks
        // `plugins.row.config` (an older DSH) or a test double that ignores
        // unknown slot names therefore contributes nothing instead of throwing.
        if (ctx.slots && typeof ctx.slots.inject === 'function' && typeof ctx.slots.register === 'function') {
          ctx.effect(() => {
            const release = ctx.slots.inject('plugins.row.config', () =>
              ctx.slots.register(
                {
                  name: 'plugins.row.config',
                  key: PLUGIN_ROW_CONFIG_KEY,
                  locale: NS,
                },
                LocalSpeechConfigPage,
              ))
            return () => { if (typeof release === 'function') release() }
          }, 'bookshelf: plugins page configuration')
        }
      },
    }
  },
})
