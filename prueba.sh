mkdir -p salida; P=io.github.mgrosasschulz_max.rumbo; A="timeout 40 adb"
timeout 120 adb install universal.apk; $A logcat -c
$A shell monkey -p $P -c android.intent.category.LAUNCHER 1; sleep 20
$A shell dumpsys package $P | grep -E 'versionCode|versionName'
echo "PID1 $($A shell pidof $P)"
$A shell dumpsys activity activities | grep -m1 ResumedActivity
$A exec-out screencap -p > salida/1.png; convert salida/1.png -resize 360x -quality 60 salida/1.jpg && echo "IMG $(base64 -w0 salida/1.jpg)"
$A logcat -d > salida/log.txt; echo "FATALES: $(grep -cE "FATAL EXCEPTION|ANR in $P" salida/log.txt)"
grep -A12 'FATAL EXCEPTION' salida/log.txt | head -30; grep -E 'Capacitor/Console' salida/log.txt | head
$A shell am force-stop $P; $A shell monkey -p $P -c android.intent.category.LAUNCHER 1; sleep 8
echo "PID2 $($A shell pidof $P)"
# v43
# v44
# final
# 46
