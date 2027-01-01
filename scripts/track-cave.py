# Generate from the actual web encode. Run from the project root with OpenCV and NumPy.
import cv2 as cv, numpy as np, json,base64
from pathlib import Path
cv.setNumThreads(4)
def pts(s):return list(zip(*[iter(map(int,s.split()))]*2))
# Every seam is a single set of tracked vertices traversed in opposite directions.
sleeve=pts('219 384 207 390 197 399 189 412 183 430 178 456 169 494 167 509')
back=pts('227 527 220 546 213 559 209 579 207 604')
inside=pts('225 383 231 381 240 383 247 390 252 402 254 415 253 441 252 461 250 475 242 517 240 542')
outside=pts('255 543 258 520 265 482 270 469 278 442')
rim=pts('281 431 282 413 279 399 273 387 264 378 253 372')
top=pts('281 431 303 427 331 422 344 419 377 413 381 413')
bottom=pts('278 442 306 436 333 432 346 430 379 424')
far=pts('337 364 348 370 362 381 374 396 381 413')
far2=pts('337 364 353 366 367 369 377 375 386 390')
cuff=pts('293 953 300 950 312 952 314 943 322 938 342 938 349 940')
cuff2=pts('456 871 467 866 485 869 492 861 501 857 514 860')
shapes={
'storm':[pts('227 287 239 276 260 259 278 250 304 240 308 234 325 228 332 229 335 244 330 250 312 253 304 252 280 263 259 273 244 285 231 298')],
'nano':[sleeve+pts('162 501 159 482 161 469 158 456 161 441 165 423 179 408 193 392 205 386'),
 back+pts('243 583 239 574 230 577 227 567 241 560'),
 inside+outside+bottom[1:]+pts('381 413')+top[-2::-1]+rim[1:]+pts('239 376'),
 far+pts('384 404')+far2[::-1]],
'beta':[sleeve+pts('163 521 158 537 156 551 154 575 151 594 152 620 150 626 153 640 155 654 165 651 184 648 197 649 195 629 200 612')+back[::-1]+pts('236 549')+inside[::-1],
 pts('219 384 215 379 217 360 223 344 232 334 249 328 268 325 273 339 295 340 309 334 322 332 325 328 337 331 344 339 343 353')+far+top[-2::-1]+rim[1:]+pts('239 376 225 383'),
 outside[::-1]+pts('271 540 298 535 334 528 351 524 357 515 369 507 369 474 375 469 379 448 379 424')+bottom[-2:0:-1],
 pts('398 376 411 385 415 381 410 365 421 363 434 356 440 343 450 357 458 371 462 388 470 399 477 424 478 443 474 455 463 464 450 467 427 463 405 461 389 455'),
 pts('373 372 388 377 386 390')],
'mh500':[pts('276 588 293 573 317 562 348 554 339 581 316 594 288 616 275 639 267 659 263 644 270 619'),
 pts('279 671 285 654 299 632 319 614 337 607 354 611 372 623 381 641 388 666 399 690 410 720 418 749 419 775 415 783 405 796 397 824 384 858 372 883 361 900 362 916 355 933')+cuff[::-1]+pts('289 937 291 920 302 899 301 884 304 867 313 848 319 818 326 805 332 787 342 768 332 758 327 741 305 728 297 718 294 694'),
 pts('400 621 410 597 422 593 442 593 464 602 485 614 509 632 531 650 551 665 560 680 560 702 553 753 547 794 531 827 525 850 519 860')+cuff2[::-1]+pts('454 851 457 828 466 812 469 775 473 748 467 740 467 719 454 716 436 704 402 695')],
'renegade':[cuff+pts('350 956 347 969 351 1000 360 1029 366 1044 365 1063 353 1066 326 1066 308 1062 300 1053 297 1036 285 1030 281 1018 285 1002 290 985'),
 cuff2+pts('515 870 510 889 511 903 521 933 531 946 540 954 542 964 538 977 524 980 506 977 480 968 471 956 462 952 450 950 431 941 426 936 428 924 438 916 439 906 450 888')]}
vertices=list(dict.fromkeys(p for paths in shapes.values() for path in paths for p in path))
ids={k:[[vertices.index(p) for p in path] for path in paths] for k,paths in shapes.items()}
x,y=np.array(vertices).T
v=cv.VideoCapture('public/gear/cave/scene.mp4')
v.set(1,192)
track=[]
for i in range(240):
 ok,img=v.read();assert ok
 g=cv.cvtColor(img,cv.COLOR_BGR2GRAY)
 if not i: ref=g
 # Only local neighborhoods of the silhouette influence the solve.
 flow=cv.calcOpticalFlowFarneback(ref[160:1130,95:635],g[160:1130,95:635],None,.5,4,33,4,7,1.5,0)
 step=cv.GaussianBlur(flow,(31,31),7)[y-160,x-95]
 # Reflections inside the lamp cannot be treated as surface features.
 step[y<310]=np.median(step[y<310],axis=0)
 # Discourage capture by the contrasting vertical rope at the knee.
 anchors=np.float32([[353,667],[365,756],[346,849],[320,941],[330,1029]])
 pos,ok,err=cv.calcOpticalFlowPyrLK(ref,g,anchors,None,winSize=(47,47),maxLevel=2)
 assert ok.all()
 for k in (0,1):
  near=(x<421)&(y>=708)
  estimate=np.interp(y[near],anchors[:,1],(pos-anchors)[:,k])
  step[near,k]=estimate+.35*np.clip(step[near,k]-estimate,-2,2)
 track.append(step)
d=np.array(track)
d=.25*np.roll(d,-1,0)+.5*d+.25*np.roll(d,1,0)
print(len(x),d.min((0,1)),d.max((0,1)),np.max(abs(np.diff(d,axis=0))))
assert np.max(abs(d))<31
Path('src/gear/cave-motion.json').write_text(json.dumps(dict(points=vertices,paths=ids,frames=[base64.b64encode(np.rint(row*4).astype('i1')).decode() for row in d]),separators=(',',':'))+'\n')
