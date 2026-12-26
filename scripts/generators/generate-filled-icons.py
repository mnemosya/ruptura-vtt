"""Embed SVG geometry used by FilledIcon; keep attribution in source SVGs."""
from pathlib import Path
import json
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[2]

# Art-only boxes for exports with attribution margins.
ART_BOXES = {'noun_Audio_8196748': [0, 0, 100, 100],
 'noun_Anchor_8188130': [0, 0, 100, 100],
 'noun_Climbing_5026510(ascensor)': [0, 0, 32.0, 32.0],
 'noun_Gloves_8340735': [0, 0, 100, 100],
 'noun_Handcuffs_699304': [0, 0, 60.0, 60.0],
 'noun_HangGlider_8112644': [0, 0, 100.0, 100.0],
 'noun_Heart_5999211': [0, 0, 60.0, 60.0],
 'noun_Lockpick_6989497': [0, 0, 100, 100],
 'noun_Zipline_268825': [0, 0, 100.0, 100.0],
 'noun_beauty_3677917': [0, 0, 60.0, 60.0],
 'noun_block_5432800': [0, 0, 24, 24],
 'noun_digitalwallet_8310695': [0, 0, 100, 100],
 'noun_flashdrive_4483089': [0, 0, 100.0, 100.0],
 'noun_globaltracking_6583453': [0, 0, 64.0, 64.0],
 'noun_hacker_5879592': [0, 0, 100, 100],
 'noun_id_7920951': [0, 0, 100.0, 100.0],
 'noun_neural_4128305': [0, 0, 24.0, 24.0],
 'noun_paint_6045428': [0, 0, 8.4666, 8.4666],
 'noun_runningshoe_8228716(antiderrapantes)': [0, 0, 100, 100],
 'noun_skippingrope_1553123': [0, 0, 100, 100],
 'noun_spray_8421659': [0, 0, 100, 100],
 'noun_vr_2226896': [0, 0, 64.0, 64.0]}

ART_BOXES["noun_Scanner_7959164"] = [0, 0, 100, 100]
ART_BOXES["noun_Lung_4303915"] = [0, 0, 90, 90]
ART_BOXES["noun_Boot_2249240"] = [0, 0, 32, 32]
ART_BOXES["noun_Bike_8339085"] = [0, 0, 100, 100]
ART_BOXES["noun_Tool_8303078"] = [0, 0, 100, 100]
ART_BOXES.update({"noun_Fitnessbracelet_4542766": [7.65, 1.9, 20.7, 32.2], "noun_buckle_7448241": [9.8, 25, 80.4, 49.9], "noun_equipmentstarnecklace_2360080": [22.5, 24, 467, 464], "noun_equipmentwizardhood_2360098": [66.5, 22, 379, 468]})
ART_BOXES.update({"noun_Hammer_8067498": [6.3, 7, 86.7, 85.4], "noun_glove_7358230": [16, 4.2, 68, 91.7], "noun_tonfa_7356580": [12.2, 6.2, 75.6, 87.7]})
ART_BOXES["noun_Bat_3547430"] = [-0.1, -0.1, 42.2, 42.2]
ART_BOXES["noun_greatsword_3547396"] = [-0.1, -0.1, 43.7, 39.1]
ART_BOXES.update({"helmet": [0, 0, 512, 512], "noun_equipmentglovearmor_2360083": [0, 0, 512, 512], "noun_equipmentlegarmor_2360077": [0, 0, 512, 512]})
ART_BOXES.update({
    "noun_armadurasubdermica_7991712": [0, 0, 100, 100],
    "noun_elixir_8401397": [0, 0, 100, 100],
    "noun_immunity_3883965": [0, 0, 100, 100],
    "noun_kiss_6493561": [0, 0, 32, 32],
    "noun_mana_8219198": [0, 0, 100, 100],
})
ART_BOXES["compound bow"] = [8, 8, 128, 128]
ART_BOXES["compound bow double"] = [8, 8, 128, 128]
ART_BOXES["noun_punch_1240119"] = [283, 328, 635, 544]
ART_BOXES["noun_Knife_3516440"] = [138, 162, 924, 876]
ART_BOXES["noun_Knife_7921815"] = [164.93, 192.64, 810.74, 850.79]
ART_BOXES["noun_Knife_3238040"] = [144.01, 94.2, 911.82, 1011.54]
ART_BOXES["noun_katana_4730056"] = [104.92, 83.06, 1005.72, 1018.42]
ART_BOXES["noun_baseballbat_3890949"] = [60, 60.07, 1079.98, 1079.84]
ART_BOXES["noun_QuiverArrows_8407587"] = [112.52, 112.54, 975.06, 974.98]
# Recorte das margens: o desenho ocupa a mesma área nos ícones.
ART_BOXES["noun_Lung_4303915"] = [12.1, 15.31, 65.8, 59.27]
ART_BOXES["noun_HangGlider_8112644"] = [12, 29, 76, 42]
ART_BOXES["noun_Blaster_4232590"] = [10.33, 21.71, 69.34, 46.58]
ART_BOXES["noun_Gloves_8340735"] = [13.04, 10.85, 76.13, 78.21]
ART_BOXES["noun_Box_7752722"] = [11.47, 10.22, 77.06, 79.55]
ART_BOXES["noun_LaserGun_4232600"] = [8.96, 12.76, 72.09, 64.48]
ART_BOXES["noun_LaserGun_4232596"] = [8.76, 13.02, 72.47, 63.96]
ART_BOXES["noun_Blaster_4232588"] = [8.21, 23.08, 73.57, 43.84]
ART_BOXES["noun_Blaster_4232591"] = [8.21, 21.7, 73.58, 46.59]
ART_BOXES["noun_Blaster_4232594"] = [7.92, 15.19, 74.16, 59.62]
ART_BOXES["noun_Blaster_4232597"] = [8.05, 17.47, 73.89, 55.05]
ART_BOXES["noun_beauty_3677917"] = [6.07, 5, 47.86, 50]
ART_BOXES["noun_neural_4128305"] = [3, 2, 18, 20]
ART_BOXES["noun_Heart_5999211"] = [7, 4.74, 46, 50.52]
ART_BOXES["noun_RollerSkate_5192593"] = [6, 5.06, 52.26, 53.95]
ART_BOXES["noun_medkit_5794368"] = [8, 15, 84, 70]
ART_BOXES["noun_runningshoe_8228716(antiderrapantes)"] = [8.28, 16.7, 83.66, 66.8]
ART_BOXES["noun_skippingrope_1553123"] = [8, 8, 83.96, 84]
ART_BOXES["noun_Blaster_4232599"] = [7.41, 14.72, 75.19, 60.56]
ART_BOXES["noun_Blaster_4232601"] = [7.25, 19.73, 75.51, 50.54]
ART_BOXES["noun_Climbing_5026510(ascensor)"] = [5.9, 2.3, 20.86, 27.42]
ART_BOXES["noun_bionicrobotarm_7001919"] = [9.58, 7.12, 80.83, 85.76]
ART_BOXES["noun_Lockpick_6989497"] = [10.87, 6.45, 78.27, 87.1]
ART_BOXES["noun_bionicleg_7356680"] = [38.56, 6.25, 41.58, 87.49]
ART_BOXES["noun_earlistening_5252153"] = [7, 14, 87, 72]
ART_BOXES["noun_globaltracking_6583453"] = [4.03, 4.65, 55.97, 54.3]
ART_BOXES["noun_kiss_6493561"] = [2.01, 6, 27.98, 20]
ART_BOXES["helmet"] = [86.39, 29.52, 339.28, 452.99]
ART_BOXES["noun_Tool_8303078"] = [6.25, 7.14, 87.5, 85.73]
ART_BOXES["noun_elixir_8401397"] = [6, 6.01, 87.99, 87.99]
ART_BOXES["noun_mana_8219198"] = [5.82, 5.82, 88.37, 88.37]
ART_BOXES["noun_paint_6045428"] = [1.26, 0.51, 5.94, 7.45]
ART_BOXES["rupturas-2-cartas"] = [2.34, 1.44, 19.32, 21.12]
ART_BOXES["dorsal"] = [18.39, 5.47, 63.18, 89.06]
ART_BOXES["noun_Anchor_8188130"] = [7.99, 5, 84, 90.01]
ART_BOXES["noun_Hoverboard_7742758"] = [5, 29.28, 90, 41.52]
ART_BOXES["noun_Scanner_7959164"] = [5.21, 13.54, 89.59, 72.92]
ART_BOXES["noun_respiratormask_6792995"] = [5, 5.7, 90, 88.6]
ART_BOXES["noun_spray_8421659"] = [23.85, 5, 52.3, 90]
ART_BOXES["noun_Blaster_4232589"] = [4.64, 24.81, 80.72, 40.38]
ART_BOXES["noun_ElectricScooter_8291684"] = [20.63, 4.49, 58.74, 91.01]
ART_BOXES["noun_Flashlight_8418741"] = [4.64, 4.68, 90.67, 90.67]
ART_BOXES["noun_equipmentglovearmor_2360083"] = [114.58, 23.93, 282.81, 464.15]
ART_BOXES["noun_equipmentlegarmor_2360077"] = [60.6, 23.89, 390.77, 464.18]
ART_BOXES["noun_vr_2226896"] = [3, 12, 58, 39]

data = {}
for folder in ("filled icons", "energy", "legacy"):
    for source in sorted((ROOT / "assets" / "icons" / folder).glob("*.svg")):
        root = ET.parse(source).getroot()
        view_box = [float(n) for n in root.attrib["viewBox"].split()]
        if source.stem in ("noun_drugs_7809670", "dorsal", "noun_Drone_8335890", "noun_ElectricScooter_8291684", "noun_Hoverboard_7742758", "noun_Robot_8483832", "noun_respiratormask_6792995", "noun_bionicleg_7356680", "noun_bionicrobotarm_7001919", "noun_Flashlight_8418741", "noun_Paper_8227159"):
            # O desenho ocupa 0..100; as margens extras incluem créditos abaixo.
            assert view_box == [-5, -10, 110, 135], source
            view_box = [0, 0, 100, 100]
        if source.stem == "noun_RollerSkate_5192593":
            assert view_box == [0, 0, 64, 80], source
            view_box = [0, 0, 64, 64]
        if source.stem in ("noun_Skateboard_1293918", "noun_earlistening_5252153", "noun_medkit_5794368"):
            assert view_box == [0, 0, 100, 125], source
            view_box = [0, 0, 100, 100]
        if source.stem == "noun_bioniccontact_6410565":
            assert view_box == [0, 0, 24, 30], source
            view_box = [0, 0, 24, 24]
        if folder == "energy":
            # Noun exports use the extra bottom 22.5 units for credit text.
            assert view_box == [0, 0, 90, 112.5], source
            view_box = [0, 0, 90, 90]
        view_box = ART_BOXES.get(source.stem, view_box)
        css_rules = {}
        for style in root.iter():
            if style.tag.split("}")[-1] == "style":
                for cls, body in re.findall(r"\.([\w-]+)\s*\{([^}]+)\}", style.text or ""):
                    rule = re.search(r"fill-rule\s*:\s*(evenodd|nonzero)", body)
                    if rule:
                        css_rules[cls] = rule.group(1)
        paths = []
        parents = {child: parent for parent in root.iter() for child in parent}
        for element in list(root.iter())[1:]:
            tag = element.tag.split("}")[-1]
            attrs = element.attrib
            if tag in ("g", "text", "title", "desc", "metadata", "defs", "style", "switch", "foreignObject"):
                if tag == "g":
                    assert all(k in {"transform", "fill-rule", "data-name", "fill", "stroke", "stroke-width"} or k.startswith("{") for k in attrs), source
                continue
            if tag == "path":
                d = attrs["d"]
            elif tag == "polygon":
                points = re.findall(r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?", attrs["points"])
                assert len(points) % 2 == 0, source
                pairs = [f"{points[i]} {points[i+1]}" for i in range(0, len(points), 2)]
                d = "M" + "L".join(pairs) + "Z"
            elif tag == "rect":
                assert "rx" not in attrs and "ry" not in attrs, source
                x, y = float(attrs.get("x", 0)), float(attrs.get("y", 0))
                w, h = float(attrs["width"]), float(attrs["height"])
                d = f"M{x} {y}h{w}v{h}h{-w}Z"
            elif tag == "circle":
                x, y, r = (float(attrs[k]) for k in ("cx", "cy", "r"))
                d = f"M{x-r} {y}a{r} {r} 0 1 0 {2*r} 0a{r} {r} 0 1 0 {-2*r} 0Z"
            else:
                raise ValueError(f"Unsupported SVG element {tag}: {source}")
            ancestry = [element]
            while ancestry[-1] in parents:
                ancestry.append(parents[ancestry[-1]])
            transforms = [node.attrib["transform"] for node in reversed(ancestry) if "transform" in node.attrib]
            fill_rule = next((node.attrib["fill-rule"] for node in ancestry if "fill-rule" in node.attrib), "nonzero")
            fill_rule = css_rules.get(attrs.get("class"), fill_rule)
            path = {"d": d, "fillRule": fill_rule}
            if transforms:
                path["transform"] = " ".join(transforms)
            paths.append(path)
        assert paths, source
        assert source.stem not in data, source
        data[source.stem] = {"viewBox": view_box, "paths": paths}

target = ROOT / "src/components/icons/filledIconData.ts"
target.write_text("// Generated by scripts/generators/generate-filled-icons.py from icones SVGs.\n"
                  "export const FILLED_ICON_DATA = " + json.dumps(data, indent=2) + " as const;\n")
print(f"Embedded {len(data)} filled icons")
