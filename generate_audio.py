import wave
import struct
import math
import random
import os

def generate_wav(filename, duration, sample_rate, generate_sample):
    with wave.open(filename, 'w') as wav_file:
        wav_file.setnchannels(1)
        wav_file.setsampwidth(2)
        wav_file.setframerate(sample_rate)
        n_samples = int(duration * sample_rate)
        
        for i in range(n_samples):
            t = float(i) / sample_rate
            sample = generate_sample(t)
            # Clip and pack
            sample = max(-1.0, min(1.0, sample))
            wav_file.writeframes(struct.pack('h', int(sample * 32767.0)))

# 1. Kick (impact noise with exponential decay)
def kick_sample(t):
    noise = random.uniform(-1.0, 1.0)
    envelope = math.exp(-t * 20.0)
    return noise * envelope * 0.8

print("Generating kick.wav...")
generate_wav("kick.wav", 0.5, 44100, kick_sample)

# 2. Goal (referee whistle + cheering noise)
def goal_sample(t):
    # Whistle: frequency modulation around 2500Hz
    whistle_freq = 2500 + math.sin(t * 15.0 * math.pi * 2) * 100
    whistle = math.sin(t * whistle_freq * math.pi * 2)
    # Whistle envelope: burst, fade out
    whistle_env = math.exp(-t * 4) if t > 0.1 else t * 10
    whistle_env = max(0, min(1, whistle_env))
    
    # Cheer: noise that fades in then out
    noise = random.uniform(-1.0, 1.0) * 0.5
    cheer_env = math.sin((t / 3.0) * math.pi) if t < 3.0 else 0
    
    return whistle * whistle_env * 0.5 + noise * cheer_env

print("Generating goal.wav...")
generate_wav("goal.wav", 3.0, 44100, goal_sample)

# 3. Crowd (steady background noise)
# Simple low-pass filtered noise simulation
last_val = 0
def crowd_sample(t):
    global last_val
    noise = random.uniform(-1.0, 1.0)
    val = last_val * 0.9 + noise * 0.1
    last_val = val
    # Add some slow amplitude modulation to simulate crowd murmur
    modulation = 0.5 + 0.5 * math.sin(t * 2.0 * math.pi * 0.1)
    return val * 1.5 * modulation

print("Generating crowd.wav...")
generate_wav("crowd.wav", 5.0, 44100, crowd_sample)

print("Done generating audios.")
