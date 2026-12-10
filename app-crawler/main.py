import argparse
import os
import subprocess

# Repo root, worked out from this file's location (app-crawler/main.py)
PROJECT_PATH = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Where crawl url lists are written. Override with the CRAWLS_DIR env var.
CRAWLS_PATH = os.environ.get("CRAWLS_DIR", os.path.join(PROJECT_PATH, "crawls"))

def init_argparse() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        usage="%(prog)s -fp [FILE PREFIX] -url [URL TO PARSE]...",
        description="Crawl a website"
    )
    parser.add_argument(
       "-fp", "--fileprefix", 
       required="true", 
       help="provide the file prefix for your crawl folder and results file"
    )
    parser.add_argument(
        "-url", required="true",
        help="url that will be crawled"
    )

    return parser

def main() -> None:

    parser= init_argparse()
    args = parser.parse_args()

    execute_spider(args.fileprefix, args.url)

# Executes the bash script which will run the Scrapy crawl command
def execute_spider(fileName, urlToCrawl):
    print("executing the crawl spider on:", fileName, urlToCrawl)
    subprocess.call([os.path.join(PROJECT_PATH, "app-crawler", "scripts", "crawler-runner.sh"), PROJECT_PATH, fileName, urlToCrawl])

def on_after_complete(crawlFilePath, filePrefix, urlToCrawl):
    print("crawl has completed")
    # e.g. <CRAWLS_PATH>/magz-test/magz-test_2020-08-02T01-19-56.619916.txt
    subprocess.call([os.path.join(PROJECT_PATH, "app-crawler", "scripts", "scanner-runner.sh"), crawlFilePath, filePrefix, urlToCrawl])


if __name__ == "__main__":
    main()
    