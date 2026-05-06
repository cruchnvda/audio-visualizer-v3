.PHONY: demo serve test test-py test-js clean

demo:
	python3 gen-demo.py

serve:
	python3 serve.py

test: test-js test-py

test-js:
	node tests/test_utils.js

test-py:
	python3 -m unittest test_serve.py -v

clean:
	rm -f audio/demo.wav
	rm -rf __pycache__
	find . -name '*.pyc' -delete
