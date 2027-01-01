mkdir -p salida; P=io.github.mgrosasschulz_max.rumbo; A="timeout 40 adb"
timeout 120 adb install universal.apk; $A shell cmd uimode night no; $A logcat -c
$A shell dumpsys webviewupdate | grep -m1 "Current WebView"
$A shell monkey -p $P -c android.intent.category.LAUNCHER 1; sleep 20
$A shell dumpsys package $P | grep -E 'versionCode|versionName'
echo "PID1 $($A shell pidof $P)"
foto(){ $A exec-out screencap -p > salida/$1.png; convert salida/$1.png -resize 360x -quality 60 salida/$1.jpg && echo "IMG$1 $(base64 -w0 salida/$1.jpg)"; }
foto 1
$A shell am force-stop $P; $A shell monkey -p $P -c android.intent.category.LAUNCHER 1; sleep 8
echo "PID2 $($A shell pidof $P)"
$A shell input swipe 540 1700 540 700 300; sleep 2; foto 2
$A logcat -d > salida/log.txt; echo "FATALES: $(grep -cE "FATAL EXCEPTION|ANR in $P" salida/log.txt)"
grep -A12 'FATAL EXCEPTION' salida/log.txt | head -30; grep -E 'Capacitor/Console' salida/log.txt | head
