import os
import json
import speech_recognition as sr
import base64
import io
from pydub import AudioSegment
import whisper
from flask import Flask, render_template, request, redirect, url_for, session, send_from_directory, jsonify
from flask_socketio import SocketIO
from werkzeug.utils import secure_filename
from datetime import datetime
import random
import time

app = Flask(__name__)
app.secret_key = 'supersecretkey'
app.config['UPLOAD_FOLDER'] = 'uploads'
app.config['RECORDINGS_FOLDER'] = 'recordings'
USER_FILE = 'users.json'
RECORDINGS_FILE = 'recordings.json'
socketio = SocketIO(app)

# Initialize the recognizer
r = sr.Recognizer()

# Load Whisper model (do this once at startup for efficiency)
model = whisper.load_model("base")

# Ensure the upload folder exists
if not os.path.exists(app.config['UPLOAD_FOLDER']):
    os.makedirs(app.config['UPLOAD_FOLDER'])

# Ensure the recordings folder exists
if not os.path.exists(app.config['RECORDINGS_FOLDER']):
    os.makedirs(app.config['RECORDINGS_FOLDER'])

# Helper functions for user data
def load_users():
    if not os.path.exists(USER_FILE):
        return {}
    with open(USER_FILE, 'r') as f:
        return json.load(f)

def save_users(users):
    with open(USER_FILE, 'w') as f:
        json.dump(users, f, indent=4)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        username = request.form['username']
        password = request.form['password']
        role = request.form['role']
        
        users = load_users()
        user = users.get(username)
        if user and user['password'] == password and user['role'] == role:
            session['username'] = username
            session['role'] = role
            if role == 'student':
                return redirect(url_for('student_dashboard'))
            else:
                return redirect(url_for('teacher_dashboard'))
        else:
            return 'Invalid credentials'
    return render_template('login.html')

@app.route('/signup', methods=['GET', 'POST'])
def signup():
    if request.method == 'POST':
        username = request.form['username']
        password = request.form['password']
        role = request.form['role']

        users = load_users()
        if username in users:
            return 'Username already exists!'
        
        users[username] = {'password': password, 'role': role}
        save_users(users)
        return redirect(url_for('login'))
    return render_template('signup.html')

@app.route('/student_dashboard')
def student_dashboard():
    if 'username' in session and session['role'] == 'student':
        files = os.listdir(app.config['UPLOAD_FOLDER'])
        recordings = load_recordings()
        return render_template('student_dashboard.html', files=files, recordings=recordings)
    return redirect(url_for('login'))

@app.route('/teacher_dashboard')
def teacher_dashboard():
    if 'username' in session and session['role'] == 'teacher':
        files = os.listdir(app.config['UPLOAD_FOLDER'])
        return render_template('teacher_dashboard.html', files=files)
    return redirect(url_for('login'))

@app.route('/live_transcription')
def live_transcription():
    if 'username' in session and session['role'] == 'teacher':
        return render_template('transcription.html')
    return redirect(url_for('login'))

@app.route('/upload', methods=['POST'])
def upload_file():
    if 'file' not in request.files:
        return redirect(request.url)
    file = request.files['file']
    if file.filename == '':
        return redirect(request.url)
    if file:
        filename = secure_filename(file.filename)
        file.save(os.path.join(app.config['UPLOAD_FOLDER'], filename))
        return redirect(url_for('teacher_dashboard'))

@app.route('/uploads/<filename>')
def download_file(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)

@app.route('/logout')
def logout():
    session.pop('username', None)
    session.pop('role', None)
    return redirect(url_for('index'))

# Teacher Dashboard Enhancements
@app.route('/manage_students')
def manage_students():
    if 'username' in session and session['role'] == 'teacher':
        users = load_users()
        students = {k: v for k, v in users.items() if v['role'] == 'student'}
        return render_template('manage_students.html', students=students)
    return redirect(url_for('login'))

@app.route('/create_quiz', methods=['GET', 'POST'])
def create_quiz():
    if 'username' in session and session['role'] == 'teacher':
        if request.method == 'POST':
            quiz_title = request.form['title']
            questions = []
            for i in range(1, 6):  # Assuming 5 questions max
                question = request.form.get(f'question_{i}')
                answer = request.form.get(f'answer_{i}')
                if question and answer:
                    questions.append({'question': question, 'answer': answer})
            
            quiz_data = {
                'title': quiz_title,
                'questions': questions,
                'created_by': session['username'],
                'created_at': datetime.now().isoformat()
            }
            
            # Save quiz to a file (in a real app, use a database)
            with open('quizzes.json', 'a') as f:
                f.write(json.dumps(quiz_data) + '\n')
            
            return redirect(url_for('teacher_dashboard'))
        return render_template('create_quiz.html')
    return redirect(url_for('login'))

@app.route('/view_analytics')
def view_analytics():
    if 'username' in session and session['role'] == 'teacher':
        # Mock analytics data
        analytics = {
            'total_students': len([u for u in load_users().values() if u['role'] == 'student']),
            'total_quizzes': len(open('quizzes.json').readlines()) if os.path.exists('quizzes.json') else 0,
            'active_sessions': random.randint(1, 10)
        }
        return render_template('view_analytics.html', analytics=analytics)
    return redirect(url_for('login'))

@app.route('/schedule_class', methods=['GET', 'POST'])
def schedule_class():
    if 'username' in session and session['role'] == 'teacher':
        if request.method == 'POST':
            class_title = request.form['title']
            class_date = request.form['date']
            class_time = request.form['time']
            
            schedule_data = {
                'title': class_title,
                'date': class_date,
                'time': class_time,
                'created_by': session['username']
            }
            
            # Save schedule to a file
            with open('schedule.json', 'a') as f:
                f.write(json.dumps(schedule_data) + '\n')
            
            return redirect(url_for('teacher_dashboard'))
        return render_template('schedule_class.html')
    return redirect(url_for('login'))

# Student Dashboard Flashcards
@app.route('/flashcards')
def flashcards():
    if 'username' in session and session['role'] == 'student':
        # Load flashcards from transcripts
        flashcards = []
        if os.path.exists('transcripts.json'):
            with open('transcripts.json', 'r') as f:
                transcripts = f.readlines()
                for transcript in transcripts:
                    data = json.loads(transcript)
                    if data['student'] == session['username']:
                        flashcards.extend(generate_flashcards(data['content']))
        
        return render_template('flashcards.html', flashcards=flashcards)
    return redirect(url_for('login'))

def generate_flashcards(content):
    # Simple flashcard generation - split content into sentences
    sentences = content.split('.')
    flashcards = []
    for sentence in sentences:
        if len(sentence.strip()) > 20:  # Only create cards for substantial sentences
            flashcards.append({
                'question': sentence.strip()[:50] + '...',
                'answer': sentence.strip()
            })
    return flashcards

# Recording Classes functionality
@app.route('/recording_classes')
def recording_classes():
    if 'username' in session and session['role'] == 'teacher':
        recordings = load_recordings()
        return render_template('recording_classes.html', recordings=recordings)
    return redirect(url_for('login'))

@app.route('/recordings/<filename>')
def download_recording(filename):
    return send_from_directory(app.config['RECORDINGS_FOLDER'], filename)

@app.route('/save_recording', methods=['POST'])
def save_recording():
    if 'username' in session and session['role'] == 'teacher':
        data = request.get_json()
        transcript = data.get('transcript', '')
        duration = data.get('duration', 0)
        start_time = data.get('start_time', time.time())

        if transcript and duration > 0:
            # Create recording filename
            recording_filename = f"recording_{session['username']}_{int(start_time)}.wav"

            # Save recording metadata
            recordings = load_recordings()
            recording_data = {
                'filename': recording_filename,
                'start_time': start_time,
                'end_time': start_time + duration,
                'duration': duration,
                'teacher': session['username'],
                'timestamp': datetime.now().isoformat(),
                'transcript': transcript
            }
            recordings.append(recording_data)
            save_recordings(recordings)

            return {'success': True, 'message': 'Recording saved successfully'}
        else:
            return {'success': False, 'message': 'Invalid recording data'}, 400
    return {'success': False, 'message': 'Unauthorized'}, 401

@app.route('/save_transcription', methods=['POST'])
def save_transcription():
    if 'username' in session and session['role'] == 'teacher':
        data = request.get_json()
        transcript = data.get('transcript', '')
        duration = data.get('duration', '00:00:00')

        if transcript:
            recordings = load_recordings()
            filename = f"transcription_{session['username']}_{int(time.time())}.txt"
            filepath = os.path.join(app.config['RECORDINGS_FOLDER'], filename)

            # Save the transcript content to a file
            with open(filepath, 'w') as f:
                f.write(transcript)

            recording_data = {
                'filename': filename,
                'duration': duration,
                'teacher': session['username'],
                'timestamp': datetime.now().isoformat(),
                'transcript': transcript
            }
            recordings.append(recording_data)
            save_recordings(recordings)
            return jsonify({'success': True, 'message': 'Transcription saved successfully'})
        else:
            return jsonify({'success': False, 'message': 'Invalid transcription data'}), 400
    return jsonify({'success': False, 'message': 'Unauthorized'}), 401

@app.route('/get_transcript/<filename>')
def get_transcript(filename):
    if 'username' in session and session['role'] == 'teacher':
        try:
            filepath = os.path.join(app.config['RECORDINGS_FOLDER'], secure_filename(filename))
            with open(filepath, 'r') as f:
                content = f.read()
            return jsonify({'success': True, 'content': content})
        except FileNotFoundError:
            return jsonify({'success': False, 'message': 'File not found.'}), 404
        except Exception as e:
            return jsonify({'success': False, 'message': str(e)}), 500
    return jsonify({'success': False, 'message': 'Unauthorized'}), 401

@app.route('/update_transcript', methods=['POST'])
def update_transcript():
    if 'username' in session and session['role'] == 'teacher':
        data = request.get_json()
        filename = data.get('filename')
        content = data.get('content')

        if not filename or not content:
            return jsonify({'success': False, 'message': 'Invalid data.'}), 400

        try:
            # Update the transcript file
            filepath = os.path.join(app.config['RECORDINGS_FOLDER'], secure_filename(filename))
            with open(filepath, 'w') as f:
                f.write(content)

            # Update the recordings.json file
            recordings = load_recordings()
            for rec in recordings:
                if rec['filename'] == filename:
                    rec['transcript'] = content
                    break
            save_recordings(recordings)

            return jsonify({'success': True, 'message': 'Transcript updated successfully.'})
        except Exception as e:
            return jsonify({'success': False, 'message': str(e)}), 500
    return jsonify({'success': False, 'message': 'Unauthorized'}), 401

def load_recordings():
    if not os.path.exists(RECORDINGS_FILE):
        return []
    with open(RECORDINGS_FILE, 'r') as f:
        return json.load(f)

def save_recordings(recordings):
    with open(RECORDINGS_FILE, 'w') as f:
        json.dump(recordings, f, indent=4)

# SocketIO event handlers
@socketio.on('audio_stream')
def handle_audio_stream(data):
    audio_data = base64.b64decode(data['audio'])

    # Convert webm to wav
    try:
        audio_segment = AudioSegment.from_file(io.BytesIO(audio_data), format="webm")
        wav_data = io.BytesIO()
        audio_segment.export(wav_data, format="wav")
        wav_data.seek(0)

        # Use Whisper to transcribe the audio
        with sr.AudioFile(wav_data) as source:
            audio = r.record(source)
        text = r.recognize_whisper(audio, model="base")

        if text:
            socketio.emit('transcript_update', {'transcript': text + ' '})

    except Exception as e:
        print(f"An error occurred during transcription: {e}")

if __name__ == '__main__':
    socketio.run(app, debug=True)
