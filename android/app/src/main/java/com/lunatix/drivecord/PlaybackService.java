package com.lunatix.drivecord;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.os.SystemClock;

/**
 * Foreground service while the web player has a track: keeps the app (and so the WebView's
 * audio) alive in the background and puts the controls on the lock screen.
 */
public class PlaybackService extends Service {

    interface Actions {
        void run(String action, double seekSeconds);
    }

    static final class Track {
        final String state, title, artist;
        final double duration, position, rate;

        Track(String state, String title, String artist, double duration, double position, double rate) {
            this.state = state;
            this.title = title;
            this.artist = artist;
            this.duration = duration;
            this.position = position;
            this.rate = rate;
        }
    }

    static PlaybackService instance;
    static Track track;
    static Actions actions;

    private static final String CHANNEL = "playback";
    private static final int ID = 1;
    private MediaSession session;

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel = new NotificationChannel(CHANNEL, "Lecture", NotificationManager.IMPORTANCE_LOW);
            getSystemService(NotificationManager.class).createNotificationChannel(channel);
        }
        session = new MediaSession(this, "Drivecord");
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { send("play", -1); }
            @Override public void onPause() { send("pause", -1); }
            @Override public void onStop() { stop(); }
            @Override public void onRewind() { send("seekbackward", -1); }
            @Override public void onFastForward() { send("seekforward", -1); }
            @Override public void onSeekTo(long ms) { send("seekto", ms / 1000.0); }
            @Override public void onCustomAction(String action, android.os.Bundle extras) { send(action, -1); }
        });
        session.setActive(true);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        // Android requires startForeground right away, whatever the command is.
        refresh();
        String action = intent == null ? null : intent.getAction();
        if ("stop".equals(action)) stop();
        else if (action != null) send(action, -1);
        if (track == null || track.state.equals("none")) stopSelf();
        return START_NOT_STICKY;
    }

    private void send(String action, double seconds) {
        if (actions != null) actions.run(action, seconds);
    }

    private void stop() {
        send("stop", -1);
        stopSelf();
    }

    void refresh() {
        Track t = track != null ? track : new Track("none", "", "", 0, 0, 1);
        boolean playing = t.state.equals("playing");

        MediaMetadata.Builder meta = new MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, t.title)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, t.artist);
        if (t.duration > 0) meta.putLong(MediaMetadata.METADATA_KEY_DURATION, (long) (t.duration * 1000));
        session.setMetadata(meta.build());
        session.setPlaybackState(new PlaybackState.Builder()
                .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
                        | PlaybackState.ACTION_STOP | PlaybackState.ACTION_SEEK_TO
                        | PlaybackState.ACTION_REWIND | PlaybackState.ACTION_FAST_FORWARD)
                // Android 13+ draws its buttons from here, not from the notification actions.
                .addCustomAction("seekbackward", "-10 s", android.R.drawable.ic_media_rew)
                .addCustomAction("seekforward", "+10 s", android.R.drawable.ic_media_ff)
                .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED,
                        (long) (t.position * 1000), playing ? (float) t.rate : 0f, SystemClock.elapsedRealtime())
                .build());

        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
                ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        PendingIntent open = PendingIntent.getActivity(this, 0,
                new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
                PendingIntent.FLAG_IMMUTABLE);
        builder.setSmallIcon(android.R.drawable.ic_media_play)
                .setContentTitle(t.title)
                .setContentText(t.artist)
                .setContentIntent(open)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(playing)
                .addAction(button(android.R.drawable.ic_media_rew, "-10 s", "seekbackward"))
                .addAction(playing ? button(android.R.drawable.ic_media_pause, "Pause", "pause")
                        : button(android.R.drawable.ic_media_play, "Lecture", "play"))
                .addAction(button(android.R.drawable.ic_media_ff, "+10 s", "seekforward"))
                .addAction(button(android.R.drawable.ic_menu_close_clear_cancel, "Arrêter", "stop"))
                .setStyle(new Notification.MediaStyle()
                        .setMediaSession(session.getSessionToken())
                        .setShowActionsInCompactView(0, 1, 2));
        Notification notification = builder.build();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(ID, notification);
        }
    }

    private Notification.Action button(int icon, String label, String action) {
        PendingIntent intent = PendingIntent.getService(this, action.hashCode(),
                new Intent(this, PlaybackService.class).setAction(action), PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Action.Builder(icon, label, intent).build();
    }

    // App swiped away: the WebView is gone, so is the sound.
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopSelf();
    }

    @Override
    public void onDestroy() {
        instance = null;
        session.release();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
