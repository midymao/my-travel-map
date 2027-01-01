"""Run from the site root with NumPy and OpenCV against the final web encode."""
import base64, json
from pathlib import Path
import cv2 as cv
import numpy as np

def points(s):
    return list(zip(*[iter(map(int,s.split()))]*2))

waist = points("281 644 327 651 401 654 472 659")
arm = points("331 371 308 377 271 404 244 468 225 518 226 541 245 587 282 628")
strap = points("331 371 349 373 358 394 361 417 340 469 300 552 308 567 353 479 384 432 388 404 373 379 354 361 337 356")
left = points("202 1083 233 1068 267 1070")
right = points("403 1091 439 1070 475 1068")
shapes = {
    "jacket":[arm[::-1]+strap[1:]+points("356 331 396 346 446 353 437 378 478 409 491 449 505 534 529 561 576 601 560 644 521 633 477 600 470 595")+waist[::-1]],
    "pants":[waist+points("492 715 507 774 512 859 483 998 478 1028 481 1048")+right[::-1]+points("405 1055 410 1018 424 889 386 795 356 899 323 975 274 1031 276 1053")+left[::-1]+points("206 1037 217 994 248 884 272 838 279 726")],
    "nano":[arm+points("286 645 251 641 218 624 210 548 209 504 221 442 232 408 272 366 306 351 337 354"),strap,points("382 415 478 435 477 446 377 428"),points("435 379 467 403 483 434 477 494 469 434")],
    "sphaera":[points("394 264 416 258 438 261 450 267 454 289 444 286 436 269 427 284 400 281")],
    "renegade":[left+points("268 1100 299 1146 297 1174 261 1178 218 1169 185 1145 190 1110"),right+points("483 1095 504 1120 543 1134 552 1152 547 1165 493 1173 402 1160 391 1147")]
}
vertices=list(dict.fromkeys(p for paths in shapes.values() for path in paths for p in path))
ids={k:[[vertices.index(p) for p in path] for path in paths] for k,paths in shapes.items()}
xy=np.float32(vertices)
video=cv.VideoCapture("public/gear/taihang/idle.mp4")
track=[]
for i in range(192):
    ok,img=video.read()
    assert ok
    gray=cv.cvtColor(img,cv.COLOR_BGR2GRAY)
    if not i:
        ref=gray
    pos,ok,_=cv.calcOpticalFlowPyrLK(ref,gray,xy,None,winSize=(33,33),maxLevel=1)
    step=pos-xy
    step[(xy[:,1]>1030)|(ok.ravel()==0)]=0
    track.append(step)
d=np.array(track)
d=.25*np.roll(d,-1,0)+.5*d+.25*np.roll(d,1,0)
assert np.max(abs(d))<10
frames=[base64.b64encode(np.rint(row*4).astype("i1")).decode() for row in d]
Path("src/gear/taihang-motion.json").write_text(json.dumps(dict(points=vertices,paths=ids,frames=frames),separators=(",",":"))+"\n")
