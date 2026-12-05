# Creates the sample photos the browser tests upload (dev/tests/img/).
import os
from PIL import Image, ImageDraw
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'img'); os.makedirs(d, exist_ok=True)
def pot(name, body, bg, w=1600, h=2000, shape='planter'):
    im = Image.new('RGB', (w, h), bg); g = ImageDraw.Draw(im)
    if shape == 'planter': g.polygon([(w*.28, h*.42), (w*.72, h*.42), (w*.66, h*.8), (w*.34, h*.8)], fill=body)
    elif shape == 'mug': g.rounded_rectangle([w*.3, h*.38, w*.64, h*.78], 40, fill=body); g.ellipse([w*.6, h*.48, w*.78, h*.66], outline=body, width=40)
    elif shape == 'vase': g.ellipse([w*.3, h*.45, w*.7, h*.85], fill=body); g.rectangle([w*.44, h*.2, w*.56, h*.5], fill=body)
    else: g.rounded_rectangle([w*.12, h*.55, w*.88, h*.68], 50, fill=body)
    im.save(os.path.join(d, name), quality=88)
pot('planter1.jpg', (38, 34, 31), (226, 222, 214)); pot('planter2.jpg', (48, 42, 38), (205, 200, 190))
pot('mug1.jpg', (240, 238, 230), (170, 160, 150), shape='mug'); pot('vase1.jpg', (110, 150, 128), (232, 230, 224), 1500, 2200, 'vase')
pot('tray1.jpg', (39, 70, 138), (236, 233, 226), 2000, 1400, 'tray'); pot('proof.jpg', (255, 255, 255), (60, 120, 90), 900, 1800, 'tray')
