mkdir -p salida; P=io.github.mgrosasschulz_max.rumbo
adb install universal.apk
adb logcat -c
adb shell monkey -p $P -c android.intent.category.LAUNCHER 1
sleep 25; adb exec-out screencap -p > salida/1.png
adb shell dumpsys package $P | grep -E 'versionCode|versionName' | tee salida/version.txt
adb shell pidof $P | tee salida/pid.txt
adb shell am force-stop $P; adb shell monkey -p $P -c android.intent.category.LAUNCHER 1; sleep 12
adb exec-out screencap -p > salida/2.png
adb shell pidof $P | tee -a salida/pid.txt
adb logcat -d > salida/log.txt
grep -E 'FATAL EXCEPTION|ANR in '$P salida/log.txt && exit 1
test "$(grep -c . salida/pid.txt)" = 2
