STOPS=[50,100,200,300,400,500,600,700,800,900,950]
def R(s): return dict(zip(STOPS,s.split()))
P={
'stone':R("#fafaf9 #f5f5f4 #e7e5e4 #d6d3d1 #a8a29e #78716c #57534e #44403c #292524 #1c1917 #0c0a09"),
'orange':R("#fff7ed #ffedd5 #fed7aa #fdba74 #fb923c #f97316 #ea580c #c2410c #9a3412 #7c2d12 #431407"),
'teal':R("#f0fdfa #ccfbf1 #99f6e4 #5eead4 #2dd4bf #14b8a6 #0d9488 #0f766e #115e59 #134e4a #042f2e"),
'tealgray':R("#f0f7f5 #dcebe7 #bcd6cf #93bab0 #6a978c #4c7a70 #3a6159 #2d4c46 #1d3531 #132824 #0b1a17"),
'sand':R("#fdfbf7 #f7f1e8 #ece3d5 #ddd0bd #b8a994 #8f8273 #6e6358 #564d44 #3d3630 #2b2520 #1c1814"),
'coral':R("#fff4f0 #ffe4da #fdc5b3 #f9a086 #f27858 #e85d3f #d1472b #ad3620 #8a2c1c #6f2619 #3c110a"),
'emerald':R("#ecfdf5 #d1fae5 #a7f3d0 #6ee7b7 #34d399 #10b981 #059669 #047857 #065f46 #064e3b #022c22"),
'amber':R("#fffbeb #fef3c7 #fde68a #fcd34d #fbbf24 #f59e0b #d97706 #b45309 #92400e #78350f #451a03"),
'rose':R("#fff1f2 #ffe4e6 #fecdd3 #fda4af #fb7185 #f43f5e #e11d48 #be123c #9f1239 #881337 #4c0519"),
'sky':R("#f0f9ff #e0f2fe #bae6fd #7dd3fc #38bdf8 #0ea5e9 #0284c7 #0369a1 #075985 #0c4a6e #082f49"),
'red':R("#fef2f2 #fee2e2 #fecaca #fca5a5 #f87171 #ef4444 #dc2626 #b91c1c #991b1b #7f1d1d #450a0a"),
'zinc':R("#fafafa #f4f4f5 #e4e4e7 #d4d4d8 #a1a1aa #71717a #52525b #3f3f46 #27272a #18181b #09090b"),
'cyan':R("#ecfeff #cffafe #a5f3fc #67e8f9 #22d3ee #06b6d4 #0891b2 #0e7490 #155e75 #164e63 #083344"),
'green':R("#f0fdf4 #dcfce7 #bbf7d0 #86efac #4ade80 #22c55e #16a34a #15803d #166534 #14532d #052e16"),
}
ACCENT_HUES=['violet','purple','indigo','fuchsia']
def ramp(hue,src,invert=False):
    out=[]
    for i,s in enumerate(STOPS):
        v=src[STOPS[len(STOPS)-1-i]] if invert else src[s]
        out.append(f"--color-{hue}-{s}:{v};")
    return ''.join(out)
PAGE_HEX=["#070b1a","#0C0816","#0b1124","#08061a","#100d22","#081321","#0d1029","#0d0a22","#101b30","#0c0816"]
CARD_HEX=["#120f2a","#302a48","#160f33","#111629","#110B22","#15132e","#15132c","#140f2e","#120d26","#1a1540","#1A1230","#171936","#201633","#1d0f2e","#26104d","#151330","#160d2b","#15112e","#120a2e","#140D24","#2a1060","#1F1533"]
THEMES={
 'grafite':dict(neutral='stone',accent='orange',bg='#121110',card='#1c1a18',inv=False,meta='#121110'),
 'verde':dict(neutral='tealgray',accent='teal',bg='#0b1a17',card='#11241f',inv=False,meta='#0b1a17'),
 'areia':dict(neutral='sand',accent='coral',bg='#fdfbf7',card='#f7f1e8',inv=True,meta='#fdfbf7'),
}
css=["/* === Paletas escolhidas pelo usuário (html[data-theme]). Gerado por scripts/gen-themes.py; o padrão MYRYRA não usa data-theme. === */"]
for name,t in THEMES.items():
    sel=f'html[data-theme="{name}"]'
    decl=ramp('slate',P[t['neutral']],t['inv'])
    for h in ACCENT_HUES: decl+=ramp(h,P[t['accent']],t['inv'])
    if t['inv']:
        for h in ['emerald','amber','rose','sky','orange','red','zinc','cyan','green']: decl+=ramp(h,P[h],True)
        decl+="--color-white:#2b2520;color-scheme:light;"
    decl+=f"--theme-bg:{t['bg']};--theme-card:{t['card']};--background:{t['bg']};--foreground:{'#2b2520' if t['inv'] else '#f4f2ee'};background:{t['bg']};"
    css.append(f"{sel}{{{decl}}}")
    css.append(f"{sel} body{{background:var(--theme-bg);}}")
    pages=",".join(f'{sel} [class~="bg-[{h}]"]' for h in PAGE_HEX)
    cards=",".join(f'{sel} [class~="bg-[{h}]"]' for h in CARD_HEX)
    css.append(f"{pages}{{background-color:var(--theme-bg);}}")
    css.append(f"{cards}{{background-color:var(--theme-card);}}")
    grads=",".join(f'{sel} [class~="{p}-[{h}]"]' for h in PAGE_HEX+CARD_HEX for p in ("from","via","to"))
    css.append(f"{grads}{{--tw-gradient-from:var(--theme-card);--tw-gradient-via:var(--theme-card);--tw-gradient-to:var(--theme-bg);}}")
open('src/app/themes.generated.css','w').write("\n".join(css)+"\n/* === fim das paletas === */\n")
print(len("\n".join(css)))
