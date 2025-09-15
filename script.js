// Connect to Socket.IO server
const socket = io();

document.addEventListener('DOMContentLoaded', function() {
    const form = document.getElementById('emergencyForm');
    const confirmation = document.getElementById('confirmation');
    
    // Form submission handler
    form.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        if (validateForm()) {
            const formData = {
                trainNumber: document.getElementById('trainNumber').value.trim(),
                coachNumber: document.getElementById('coachNumber').value.trim(),
                seatNumber: document.getElementById('seatNumber').value.trim(),
                patientName: document.getElementById('patientName').value.trim(),
                mobileNumber: document.getElementById('mobileNumber').value.trim(),
                emergencyType: document.getElementById('emergencyType').value,
                description: document.getElementById('description').value.trim(),
                currentStation: document.getElementById('currentStation').value.trim(),
                location: {
                    type: 'Point',
                    coordinates: [0, 0] // This would be replaced with actual geolocation in a real app
                }
            };
            
            try {
                // Show loading state
                const submitBtn = form.querySelector('button[type="submit"]');
                const originalBtnText = submitBtn.innerHTML;
                submitBtn.disabled = true;
                submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sending...';
                
                // Send data to server
                const response = await fetch('/api/emergency', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(formData)
                });
                
                const data = await response.json();
                
                if (data.success) {
                    // Show success message
                    form.style.display = 'none';
                    confirmation.style.display = 'block';
                    confirmation.scrollIntoView({ behavior: 'smooth' });
                    
                    // Join train room for real-time updates
                    socket.emit('joinRoom', `train_${formData.trainNumber}`);
                    
                    // Listen for status updates
                    socket.on('statusUpdated', (emergency) => {
                        if (emergency._id === data.data._id) {
                            updateStatusUI(emergency.status);
                        }
                    });
                    
                } else {
                    throw new Error(data.error || 'Failed to submit emergency report');
                }
            } catch (error) {
                alert('Error submitting emergency report: ' + error.message);
                console.error('Error:', error);
            } finally {
                // Reset button state
                const submitBtn = form.querySelector('button[type="submit"]');
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalBtnText;
            }
        }
    });
    
    // Form validation
    function validateForm() {
        let isValid = true;
        
        // Validate mobile number
        const mobileNumber = document.getElementById('mobileNumber').value;
        const mobileRegex = /^[6-9]\d{9}$/;
        if (!mobileRegex.test(mobileNumber)) {
            showError('mobileNumber', 'Please enter a valid 10-digit mobile number');
            isValid = false;
        } else {
            hideError('mobileNumber');
        }
        
        // Validate required fields
        const requiredFields = ['trainNumber', 'coachNumber', 'seatNumber', 'patientName', 'emergencyType', 'description'];
        requiredFields.forEach(fieldId => {
            const field = document.getElementById(fieldId);
            if (!field.value.trim()) {
                showError(fieldId, 'This field is required');
                isValid = false;
            } else {
                hideError(fieldId);
            }
        });
        
        return isValid;
    }
    
    // Show error message
    function showError(fieldId, message) {
        const field = document.getElementById(fieldId);
        let errorElement = field.nextElementSibling;
        
        // Create error element if it doesn't exist
        if (!errorElement || !errorElement.classList.contains('error-message')) {
            errorElement = document.createElement('div');
            errorElement.className = 'error-message';
            field.parentNode.insertBefore(errorElement, field.nextSibling);
        }
        
        // Style the field and show error message
        field.classList.add('error');
        errorElement.textContent = message;
        errorElement.style.display = 'block';
    }
    
    // Hide error message
    function hideError(fieldId) {
        const field = document.getElementById(fieldId);
        const errorElement = field.nextElementSibling;
        
        if (errorElement && errorElement.classList.contains('error-message')) {
            field.classList.remove('error');
            errorElement.style.display = 'none';
        }
    }
    
    // Real-time validation for mobile number
    document.getElementById('mobileNumber').addEventListener('input', function() {
        const mobileNumber = this.value;
        if (mobileNumber.length > 0) {
            const mobileRegex = /^[6-9]\d{0,9}$/;
            if (!mobileRegex.test(mobileNumber)) {
                showError('mobileNumber', 'Please enter a valid mobile number starting with 6-9');
            } else if (mobileNumber.length !== 10) {
                showError('mobileNumber', 'Mobile number must be 10 digits');
            } else {
                hideError('mobileNumber');
            }
        } else {
            hideError('mobileNumber');
        }
    });
});

// Update UI based on status
function updateStatusUI(status) {
    const statusElement = document.getElementById('status-message');
    if (!statusElement) return;
    
    const statusMessages = {
        'reported': 'Help request has been received',
        'acknowledged': 'Your emergency has been acknowledged',
        'assistance_sent': 'Help is on the way!',
        'resolved': 'Emergency has been resolved'
    };
    
    const statusClasses = {
        'reported': 'status-reported',
        'acknowledged': 'status-acknowledged',
        'assistance_sent': 'status-assistance',
        'resolved': 'status-resolved'
    };
    
    // Update status message
    statusElement.textContent = statusMessages[status] || 'Status updated';
    statusElement.className = 'status-message ' + (statusClasses[status] || '');
}

// Reset form function (called from HTML)
function resetForm() {
    const form = document.getElementById('emergencyForm');
    const confirmation = document.getElementById('confirmation');
    
    form.reset();
    form.style.display = 'block';
    confirmation.style.display = 'none';
    
    // Clear any error messages
    document.querySelectorAll('.error-message').forEach(el => {
        el.style.display = 'none';
    });
    
    // Remove error classes
    document.querySelectorAll('.error').forEach(el => {
        el.classList.remove('error');
    });
    
    // Scroll back to form
    form.scrollIntoView({ behavior: 'smooth' });
}
