# Pasted pages, by layout

Each file copies the layout of one real listing page as "select all, copy, paste" gives it: the order of the lines, the labels, the menu, the cookie banner and the footer. Streets, numbers, prices and all free text are invented, so these files may be committed. Layouts seen on 23 December 2026.

| File | Layout seen at | What makes it hard |
|---|---|---|
| `a_howoge.txt` | HOWOGE | Address over two lines, tab between label and value, "Etagenzahl" next to "Zimmer", a room list with areas, an honest warning against fraud, a stock number that looks like a postcode |
| `b_degewo.txt` | degewo | Cookie banner first, number and unit on two lines, label above value, costs under 100 euro, prices per m² |
| `c_gesobau.txt` | GESOBAU | Names of other districts in the text about the area, "Miete inkl. NK", the company's own address at the bottom |
| `d_wbm.txt` | WBM | Primary energy where one expects end energy, the company's address in the consent text, an honest warning against fraud |
| `e_stadtundland.txt` | STADT UND LAND | Label above value for everything, floor written as "1.G RE" in the title |
| `f_no_address.txt` | Own, after what portals do | The listing hides its address, the page still shows the address of the agency |
| `h_ads.txt` | Own, after how small-ad sites write. Written from memory, **not checked against a real page** | Label and value stuck together, a price without a label, other ads by the same person |
| `g_value_above.txt` | Own | Value above label for everything |

`expected.json` says what a person would read from each page.
