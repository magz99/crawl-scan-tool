import argparse
import os
import subprocess

# Repo root, worked out from this file's location (app-crawler/main.py)
PROJECT_PATH = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Where crawl url lists are written. Override with the CRAWLS_DIR env var.
CRAWLS_PATH = os.environ.get("CRAWLS_DIR", os.path.join(PROJECT_PATH, "crawls"))

def init_argparse() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        usage="%(prog)s -fp [FILE PREFIX] -url [URL TO PARSE] [-level a|aa|aaa]",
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
    parser.add_argument(
        "-level", choices=["a", "aa", "aaa"], default="aa",
        help="WCAG level to test up to, plus axe best practices (default: aa)"
    )

    return parser

def main() -> None:

    parser= init_argparse()
    args = parser.parse_args()

    execute_spider(args.fileprefix, args.url, args.level)

# Executes the bash script which will run the Scrapy crawl command
def execute_spider(fileName, urlToCrawl, level="aa"):
    print("executing the crawl spider on:", fileName, urlToCrawl, "at level", level)
    subprocess.call([os.path.join(PROJECT_PATH, "app-crawler", "scripts", "crawler-runner.sh"),
                     PROJECT_PATH, fileName, urlToCrawl, level])

def on_after_complete(crawlFilePath, filePrefix, urlToCrawl, level="aa"):
    print("crawl has completed")
    # e.g. <CRAWLS_PATH>/magz-test/magz-test_2020-08-02T01-19-56.619916.txt
    subprocess.call([os.path.join(PROJECT_PATH, "app-crawler", "scripts", "scanner-runner.sh"),
                     crawlFilePath, filePrefix, urlToCrawl, level])


if __name__ == "__main__":
    main()
    